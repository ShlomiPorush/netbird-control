// Modified by netbird-control on 2026-12-04. See NOTICE.md.
import Button from "@nb/components/Button";
import HelpText from "@nb/components/HelpText";
import { Input } from "@nb/components/Input";
import { Label } from "@nb/components/Label";
import {
  Modal,
  ModalContent,
  ModalHeading,
  ModalFooter,
  ModalTrigger,
} from "@nb/components/modal/Modal";
import Paragraph from "@nb/components/Paragraph";
import { PeerGroupSelector } from "@nb/components/PeerGroupSelector";
import { IconMailForward } from "@tabler/icons-react";
import { cn } from "@nb/utils/helpers";
import { CheckIcon, Loader2, MailIcon, StarIcon, User2 } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import Avatar1 from "@nb/assets/avatars/009.jpg";
import Avatar2 from "@nb/assets/avatars/030.jpg";
import Avatar3 from "@nb/assets/avatars/063.jpg";
import Avatar4 from "@nb/assets/avatars/086.jpg";
import type { Group } from "@nb/interfaces/Group";
import { Role } from "@nb/interfaces/User";
import { UserRoleSelector } from "@nb/modules/users/UserRoleSelector";
import { useInviteDefaultGroups, useGroups } from "@/lib/queries";
import { useInviteUser, useSaveInviteDefaultGroups } from "@/lib/mutations";

type Props = {
  children: React.ReactNode;
};

export default function UserInviteModal({ children }: Readonly<Props>) {
  const [open, setOpen] = useState(false);

  return (
    <Modal open={open} onOpenChange={setOpen} key={open ? 1 : 0}>
      <ModalTrigger asChild={true}>{children}</ModalTrigger>
      {open && <UserInviteModalContent onInvited={() => setOpen(false)} />}
    </Modal>
  );
}

type ModalProps = {
  onInvited: () => void;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function sameIds(a: string[], b: string[]) {
  if (a.length !== b.length) return false;
  return [...a].sort().join("|") === [...b].sort().join("|");
}

export function UserInviteModalContent({ onInvited }: Readonly<ModalProps>) {
  const { data: allGroups } = useGroups();
  const { data: defaults } = useInviteDefaultGroups();
  const invite = useInviteUser();
  const saveDefaults = useSaveInviteDefaultGroups();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>(Role.User);
  const [selectedGroups, setSelectedGroups] = useState<Group[]>([]);
  const [error, setError] = useState("");
  const [savedDefault, setSavedDefault] = useState(false);
  const [prefilled, setPrefilled] = useState(false);

  const groupOptions = useMemo<Group[] | undefined>(
    () =>
      allGroups
        ?.filter((g) => g.name !== "All")
        .map((g) => ({
          id: g.id,
          name: g.name,
          issued: g.issued as Group["issued"],
          peers_count: g.peers_count,
          resources_count: g.resources_count,
        })),
    [allGroups],
  );

  const defaultIds = useMemo(() => {
    if (!defaults || !groupOptions) return null;
    const live = new Set(groupOptions.map((g) => g.id));
    return (defaults.groups || []).filter((id) => live.has(id));
  }, [defaults, groupOptions]);

  useEffect(() => {
    if (prefilled || !defaultIds || !groupOptions) return;
    setPrefilled(true);
    if (defaultIds.length) {
      setSelectedGroups(
        groupOptions.filter((g) => defaultIds.includes(g.id as string)),
      );
    }
  }, [defaultIds, groupOptions, prefilled]);

  const selectedIds = useMemo(
    () => selectedGroups.map((g) => g.id as string),
    [selectedGroups],
  );

  const differsFromDefault = !!defaultIds && !sameIds(defaultIds, selectedIds);

  useEffect(() => {
    setSavedDefault(false);
  }, [selectedIds]);

  const saveAsDefault = async () => {
    if (saveDefaults.isPending) return;
    try {
      await saveDefaults.mutateAsync(selectedIds);
      setSavedDefault(true);
    } catch (e) {
      setError((e as Error).message || "Failed to save the default.");
    }
  };

  const isValidEmail = useMemo(() => {
    return EMAIL_PATTERN.test(email.trim());
  }, [email]);

  const isDisabled = useMemo(() => {
    return name.trim().length === 0 || !isValidEmail || invite.isPending;
  }, [name, isValidEmail, invite.isPending]);

  const handleSubmit = async () => {
    if (isDisabled) return;
    setError("");
    try {
      await invite.mutateAsync({
        name: name.trim(),
        email: email.trim(),
        role,
        autoGroups: selectedIds,
      });
      onInvited();
    } catch (e) {
      setError((e as Error).message || "Failed to send the invitation.");
    }
  };

  return (
    <ModalContent maxWidthClass={"max-w-lg relative"} showClose={true}>
      <div
        className={
          "h-full w-full absolute left-0 top-0 rounded-md overflow-hidden z-0"
        }
      >
        <div
          className={
            "bg-gradient-to-b from-nb-gray-900/20 via-transparent to-transparent w-full h-full rounded-md"
          }
        ></div>
      </div>
      <UserAvatars />

      <div
        className={
          "mx-auto text-center flex flex-col items-center justify-center mt-6"
        }
      >
        <ModalHeading>
          <h2 className={"text-lg my-0 leading-[1.5 text-center]"}>
            Invite User
          </h2>
        </ModalHeading>
        <Paragraph className={cn("text-sm text-center max-w-xs")}>
          Invite a user to your network and set their permissions.
        </Paragraph>
      </div>

      <div
        className={
          "px-8 max-sm:px-4 py-3 flex flex-col gap-6 mt-4 relative z-10"
        }
      >
        <div className={"flex flex-col gap-4"}>
          <Input
            customPrefix={
              <div className={"flex items-center gap-2"}>
                <User2 size={16} className={"text-nb-gray-300"} />
              </div>
            }
            placeholder={"John Doe"}
            value={name}
            maxLength={100}
            autoFocus={true}
            aria-label={"Name"}
            onChange={(e) => setName(e.target.value)}
          />
          <Input
            type={"email"}
            className={"w-full"}
            customPrefix={
              <div className={"flex items-center gap-2"}>
                <MailIcon size={16} className={"text-nb-gray-300"} />
              </div>
            }
            placeholder={"hello@netbird.io"}
            value={email}
            aria-label={"Email"}
            onChange={(e) => setEmail(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleSubmit();
            }}
          />
          <UserRoleSelector
            value={role}
            onChange={setRole}
            hideOwner={true}
            hideBillingAdmin={true}
          />
        </div>

        <div className={"mb-4"}>
          <Label>Auto-assigned groups</Label>
          <HelpText>
            Groups will be assigned to peers added by this user.
          </HelpText>
          <PeerGroupSelector
            groups={groupOptions}
            onChange={setSelectedGroups}
            values={selectedGroups}
            hideAllGroup={true}
          />
          <div className={"mt-2 h-5 text-xs"}>
            {savedDefault ? (
              <span
                className={
                  "inline-flex items-center gap-1.5 text-green-600 dark:text-green-500"
                }
              >
                <CheckIcon size={12} />
                Saved As Default
              </span>
            ) : (
              differsFromDefault && (
                <button
                  type={"button"}
                  onClick={saveAsDefault}
                  disabled={saveDefaults.isPending}
                  className={
                    "inline-flex items-center gap-1.5 text-nb-gray-400 hover:text-netbird disabled:opacity-60 transition-colors"
                  }
                >
                  <StarIcon size={12} />
                  {saveDefaults.isPending
                    ? "Saving..."
                    : "Save Selection As Default"}
                </button>
              )
            )}
          </div>
        </div>
        {error ? (
          <p className={"-mt-4 text-sm text-red-500"} role={"alert"}>
            {error}
          </p>
        ) : (
          <HelpText className={"-mt-4"}>
            NetBird e-mails the invitation. The user appears as Invited until
            they sign in.
          </HelpText>
        )}
      </div>

      <ModalFooter className={"items-center"}>
        <Button
          variant={"primary"}
          className={"w-full"}
          disabled={isDisabled}
          onClick={handleSubmit}
        >
          {invite.isPending ? (
            <>
              <Loader2 size={16} className={"animate-spin"} />
              Sending...
            </>
          ) : (
            <>
              Send Invitation
              <IconMailForward size={16} />
            </>
          )}
        </Button>
      </ModalFooter>
    </ModalContent>
  );
}

function UserAvatars() {
  return (
    <div className={"flex items-center justify-center relative"}>
      <div
        className={
          "flex items-center justify-center absolute left-0 top-0 w-full h-full -z-10"
        }
      >
        <div
          className={
            "w-10 h-10 shrink-0 bg-netbird/20 rounded-full inline-flex animate-ping duration-3000"
          }
        />
      </div>
      <div
        className={
          "w-14 h-14 relative top-2 overflow-hidden -right-8 bg-nb-gray-950 rounded-full flex items-center justify-center border-4 border-nb-gray-950"
        }
      >
        <img src={Avatar1} alt={""} />
      </div>
      <div
        className={
          "w-14 h-14 relative top-1 overflow-hidden -right-4 bg-nb-gray-950 rounded-full flex items-center justify-center border-4 border-nb-gray-950"
        }
      >
        <img src={Avatar2} alt={""} />
      </div>

      <div
        className={
          "w-14 h-14 z-20 relative overflow-hidden bg-nb-gray-930 rounded-full flex items-center justify-center border-4 border-nb-gray-950"
        }
      >
        <User2 size={24} className={"text-netbird"} />
      </div>
      <div
        className={
          "w-14 h-14 relative overflow-hidden z-10 top-1 -left-4 bg-nb-gray-950 rounded-full flex items-center justify-center border-4 border-nb-gray-950"
        }
      >
        <img src={Avatar3} alt={""} />
      </div>
      <div
        className={
          "w-14 h-14 relative overflow-hidden z-0 top-2 -left-8 bg-nb-gray-950 rounded-full flex items-center justify-center border-4 border-nb-gray-950"
        }
      >
        <img src={Avatar4} alt={""} />
      </div>
    </div>
  );
}

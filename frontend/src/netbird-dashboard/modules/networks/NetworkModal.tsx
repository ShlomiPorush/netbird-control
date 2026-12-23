// Modified by netbird-control on 2026-12-02. See NOTICE.md.
"use client";

import Button from "@nb/components/Button";
import { Callout } from "@nb/components/Callout";
import { Checkbox } from "@nb/components/Checkbox";
import HelpText from "@nb/components/HelpText";
import InlineLink from "@nb/components/InlineLink";
import { Input } from "@nb/components/Input";
import { Label } from "@nb/components/Label";
import {
  Modal,
  ModalClose,
  ModalContent,
  ModalFooter,
} from "@nb/components/modal/Modal";
import ModalHeader from "@nb/components/modal/ModalHeader";
import Paragraph from "@nb/components/Paragraph";
import Separator from "@nb/components/Separator";
import { Textarea } from "@nb/components/Textarea";
import { AlertTriangle, ExternalLinkIcon, PlusCircle } from "lucide-react";
import { useId, useRef, useState } from "react";
import NetworkRoutesIcon from "@nb/assets/icons/NetworkRoutesIcon";
import { isDefiniteRefusal } from "@/components/networks/networkRules";
import { useCreateNetwork, useUpdateNetwork } from "@/lib/mutations";
import type { Network } from "@/lib/types";

type EditedNetwork = Pick<
  Network,
  "id" | "name" | "description" | "allowDuplicates" | "allowCrossNetwork"
>;

type Props = {
  open: boolean;
  setOpen: (open: boolean) => void;
  network?: EditedNetwork;
  onCreated?: (id: string, notice?: string) => void;
};

export default function NetworkModal({
  open,
  setOpen,
  network,
  onCreated,
}: Readonly<Props>) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (next || !busy) setOpen(next);
      }}
    >
      {open && (
        <NetworkModalContent
          busy={busy}
          setBusy={setBusy}
          network={network}
          onClose={() => setOpen(false)}
          onCreated={(id, notice) => {
            setOpen(false);
            onCreated?.(id, notice);
          }}
        />
      )}
    </Modal>
  );
}

type ContentProps = {
  busy: boolean;
  setBusy: (busy: boolean) => void;
  network?: EditedNetwork;
  onClose: () => void;
  onCreated: (id: string, notice?: string) => void;
};

const UNCONFIRMED_CREATE =
  "NetBird didn't confirm the network was created. Check the network list before you try again.";

export const NetworkModalContent = ({
  busy,
  setBusy,
  network,
  onClose,
  onCreated,
}: ContentProps) => {
  const [name, setName] = useState(network?.name || "");
  const [description, setDescription] = useState(network?.description || "");
  const [allowDuplicates, setAllowDuplicates] = useState(
    !!network?.allowDuplicates,
  );
  const [allowCrossNetwork, setAllowCrossNetwork] = useState(
    !!network?.allowCrossNetwork,
  );
  const [opened] = useState(() => ({
    allowDuplicates: !!network?.allowDuplicates,
    allowCrossNetwork: !!network?.allowCrossNetwork,
  }));
  const [error, setError] = useState("");
  const [unconfirmed, setUnconfirmed] = useState(false);
  const submitting = useRef(false);
  const create = useCreateNetwork();
  const update = useUpdateNetwork();
  const allowDuplicatesId = useId();
  const allowCrossNetworkId = useId();

  const updateNetwork = async (id: string, trimmed: string) => {
    try {
      await update.mutateAsync({
        id,
        name: trimmed,
        description: description.trim(),
        ...(allowDuplicates !== opened.allowDuplicates && { allowDuplicates }),
        ...(allowCrossNetwork !== opened.allowCrossNetwork && {
          allowCrossNetwork,
        }),
      });
      onClose();
    } catch (e) {
      setError("Failed: " + (e as Error).message);
    }
    submitting.current = false;
    setBusy(false);
  };

  const createNetwork = async (trimmed: string) => {
    let id: string | undefined;
    try {
      id = (await create.mutateAsync({
        name: trimmed,
        description: description.trim(),
      }))?.id;
    } catch (e) {
      if (isDefiniteRefusal(e)) {
        setError("Failed: " + (e as Error).message);
        submitting.current = false;
        setBusy(false);
        return;
      }
    }
    if (!id) {
      setUnconfirmed(true);
      setBusy(false);
      return;
    }
    let notice: string | undefined;
    if (allowDuplicates || allowCrossNetwork) {
      try {
        await update.mutateAsync({ id, allowDuplicates, allowCrossNetwork });
      } catch (e) {
        notice = `The network was created, but its address settings weren't confirmed saved: ${(e as Error).message}. Check them in Edit Network.`;
      }
    }
    setBusy(false);
    onCreated(id, notice);
  };

  const submit = () => {
    if (submitting.current) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Name is required.");
      return;
    }
    submitting.current = true;
    setBusy(true);
    setError("");
    if (network) void updateNetwork(network.id, trimmed);
    else void createNetwork(trimmed);
  };

  return (
    <ModalContent maxWidthClass={"max-w-xl"}>
      <ModalHeader
        icon={<NetworkRoutesIcon className={"fill-current"} />}
        title={network ? "Edit Network" : "Add Network"}
        description={
          network
            ? network.name || network.id
            : "Access internal resources in LANs and VPC by adding a network."
        }
        color={"netbird"}
      />
      <Separator />
      <div className={"px-8 flex-col flex gap-6 py-6"}>
        <div>
          <Label>Network Name</Label>
          <HelpText>Provide a unique name for the network.</HelpText>
          <Input
            tabIndex={0}
            autoFocus={true}
            data-testid="network-name-input"
            placeholder={"e.g., Office Network"}
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") submit();
            }}
          />
        </div>
        <div>
          <Label>Description (optional)</Label>
          <HelpText>
            Write a short description to add more context to this network.
          </HelpText>
          <Textarea
            data-testid="network-description-input"
            placeholder={"e.g., Berlin, Münzstraße 12 "}
            value={description}
            rows={3}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
        <div className={"flex items-start gap-3"}>
          <Checkbox
            id={allowDuplicatesId}
            className={"mt-0.5"}
            checked={allowDuplicates}
            onCheckedChange={(value) => setAllowDuplicates(value === true)}
            data-testid="network-allow-duplicates"
          />
          <div>
            <Label htmlFor={allowDuplicatesId} className={"cursor-pointer"}>
              Allow Duplicate Addresses
            </Label>
            <HelpText className={"mb-0"}>
              Skip the duplicate/overlapping-address check for resources in
              this network - for setups that intentionally reuse the same
              addresses (e.g. identical private ranges behind different routing
              peers).
            </HelpText>
          </div>
        </div>
        <div className={"flex items-start gap-3"}>
          <Checkbox
            id={allowCrossNetworkId}
            className={"mt-0.5"}
            checked={allowCrossNetwork}
            onCheckedChange={(value) => setAllowCrossNetwork(value === true)}
            data-testid="network-allow-cross-network"
          />
          <div>
            <Label htmlFor={allowCrossNetworkId} className={"cursor-pointer"}>
              Allow Addresses From Other Networks
            </Label>
            <HelpText className={"mb-0"}>
              Let this network add an address that is already used in another
              network, overlaps one, or resolves to one by DNS. Leave it off so people who edit this
              network can't reach other networks' addresses through it.
            </HelpText>
          </div>
        </div>
        {(error || unconfirmed) && (
          <Callout
            variant={"error"}
            icon={
              <AlertTriangle
                size={14}
                className={"shrink-0 relative top-[3px]"}
              />
            }
          >
            {unconfirmed ? UNCONFIRMED_CREATE : error}
          </Callout>
        )}
      </div>

      <ModalFooter className={"items-center"}>
        <div className={"w-full"}>
          <Paragraph className={"text-sm mt-auto"}>
            Learn more about
            <InlineLink
              href={"https://docs.netbird.io/how-to/networks"}
              target={"_blank"}
            >
              Networks
              <ExternalLinkIcon size={12} />
            </InlineLink>
          </Paragraph>
        </div>
        <div className={"flex gap-3 w-full justify-end"}>
          <ModalClose asChild={true}>
            <Button variant={"secondary"}>Cancel</Button>
          </ModalClose>

          <Button
            variant={"primary"}
            data-testid={"submit-network"}
            disabled={!name.trim() || busy || unconfirmed}
            onClick={submit}
          >
            {busy ? (
              "Saving..."
            ) : network ? (
              "Save Changes"
            ) : (
              <>
                <PlusCircle size={16} />
                Add Network
              </>
            )}
          </Button>
        </div>
      </ModalFooter>
    </ModalContent>
  );
};

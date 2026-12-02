// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import HelpText from "@nb/components/HelpText";
import InlineLink from "@nb/components/InlineLink";
import { Input } from "@nb/components/Input";
import { Label } from "@nb/components/Label";
import { ModalClose, ModalFooter } from "@nb/components/modal/Modal";
import Paragraph from "@nb/components/Paragraph";
import { validator } from "@nb/utils/helpers";
import { isEmpty } from "lodash";
import { ExternalLinkIcon } from "lucide-react";
import { useMemo, useState } from "react";
import NetBirdIcon from "@nb/assets/icons/NetBirdIcon";
import type { PostureChecks } from "@/lib/types";
import { PostureCheckCard } from "@nb/modules/posture-checks/ui/PostureCheckCard";

type Props = {
  value?: PostureChecks["nb_version_check"];
  onChange: (value: PostureChecks["nb_version_check"]) => void;
  disabled?: boolean;
};

export const PostureCheckNetBirdVersion = ({
  value,
  onChange,
  disabled,
}: Props) => {
  const [open, setOpen] = useState(false);

  return (
    <PostureCheckCard
      open={open}
      setOpen={setOpen}
      key={open ? 1 : 0}
      active={!!value}
      title={"NetBird Client Version"}
      description={
        "Restrict access to peers with a specific NetBird client version."
      }
      icon={<NetBirdIcon size={18} />}
      modalWidthClass={"max-w-lg"}
      onReset={() => onChange(undefined)}
    >
      <CheckContent
        value={value}
        onChange={(v) => {
          onChange(v);
          setOpen(false);
        }}
        disabled={disabled}
      />
    </PostureCheckCard>
  );
};

const CheckContent = ({ value, onChange, disabled }: Props) => {
  const [version, setVersion] = useState(value?.min_version || "");

  const trimmed = version.trim();

  const versionError = useMemo(() => {
    if (trimmed == "") return "";
    const validSemver = validator.isValidVersion(trimmed);
    if (!validSemver)
      return "Please enter a valid version, e.g., 0.2, 0.2.0, 0.2.0-alpha.1";
  }, [trimmed]);

  const canSave = useMemo(() => {
    return (
      !versionError &&
      trimmed !== value?.min_version &&
      !isEmpty(trimmed) &&
      !disabled
    );
  }, [trimmed, versionError, value, disabled]);

  return (
    <>
      <div className={"flex flex-col px-8 gap-3 pb-6"}>
        <div>
          <Label>Minimum required version</Label>
          <HelpText>
            Only peers with the minimum specified NetBird client version will
            have access to the network.
          </HelpText>
          <div>
            <Input
              className={"max-w-[200px]"}
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              placeholder={"e.g., 0.25.0"}
              error={versionError}
              customPrefix={"Version"}
              disabled={disabled}
            />
          </div>
        </div>
      </div>
      <ModalFooter className={"items-center"}>
        <div className={"w-full"}>
          <Paragraph className={"text-sm mt-auto"}>
            Learn more about
            <InlineLink
              href={
                "https://docs.netbird.io/how-to/manage-posture-checks#net-bird-client-version-check"
              }
              target={"_blank"}
            >
              Client Version Check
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
            disabled={!canSave}
            onClick={() => {
              onChange({ min_version: trimmed });
            }}
          >
            Save
          </Button>
        </div>
      </ModalFooter>
    </>
  );
};

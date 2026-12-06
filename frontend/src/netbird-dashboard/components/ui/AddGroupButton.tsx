// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import HelpText from "@nb/components/HelpText";
import InlineLink from "@nb/components/InlineLink";
import { Input } from "@nb/components/Input";
import { Label } from "@nb/components/Label";
import {
  Modal,
  ModalClose,
  ModalContent,
  ModalFooter,
  ModalTrigger,
} from "@nb/components/modal/Modal";
import { ExternalLinkIcon, FolderGit2Icon, PlusCircle } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCreateGroup } from "@/lib/mutations";
import ModalHeader from "../modal/ModalHeader";
import Paragraph from "../Paragraph";
import Separator from "../Separator";

export const AddGroupButton = () => {
  const create = useCreateGroup();
  const [name, setName] = useState<string>("");
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  const trimmed = name.trim();

  const createGroup = async () => {
    if (!trimmed || create.isPending) return;
    setError("");
    try {
      const group = await create.mutateAsync(trimmed);
      setOpen(false);
      setName("");
      navigate(`/groups/${encodeURIComponent(group.id)}`);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setError("");
      }}
    >
      <ModalTrigger asChild>
        <Button
          variant={"primary"}
          size={"sm"}
          className={"ml-auto h-[42px]"}
          data-testid="open-create-group"
        >
          <PlusCircle size={16} />
          Create Group
        </Button>
      </ModalTrigger>
      <ModalContent maxWidthClass={"max-w-xl"}>
        <ModalHeader
          icon={<FolderGit2Icon size={18} />}
          title="Create Group"
          description="Create a group to manage and organize access in your network"
          color="netbird"
        />
        <Separator />
        <div className={"px-8 flex-col flex gap-6 py-6"}>
          <div>
            <Label>Name</Label>
            <HelpText>Set an easily identifiable name for your group</HelpText>
            <Input
              tabIndex={0}
              data-testid="group-name-input"
              placeholder={"e.g., Developers"}
              value={name}
              maxLength={100}
              autoFocus
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") createGroup();
              }}
            />
            {error && (
              <p className={"mt-2 text-sm !text-red-500"} role={"alert"}>
                {error}
              </p>
            )}
          </div>
        </div>
        <ModalFooter className={"items-center"}>
          <div className={"w-full"}>
            <Paragraph className={"text-sm mt-auto"}>
              Learn more about
              <InlineLink
                href={"https://docs.netbird.io/how-to/manage-network-access"}
                target={"_blank"}
              >
                Groups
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
              data-testid={"create-group"}
              disabled={!trimmed || create.isPending}
              onClick={createGroup}
            >
              <PlusCircle size={16} />
              {create.isPending ? "Creating..." : "Create Group"}
            </Button>
          </div>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};

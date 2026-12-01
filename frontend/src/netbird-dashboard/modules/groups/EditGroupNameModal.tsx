// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import { Input } from "@nb/components/Input";
import {
  Modal,
  ModalClose,
  ModalContent,
  ModalFooter,
} from "@nb/components/modal/Modal";
import ModalHeader from "@nb/components/modal/ModalHeader";
import { trim } from "lodash";
import * as React from "react";
import { useMemo, useState } from "react";
import { useGroups } from "@/lib/queries";

type Props = {
  initialName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (name: string) => Promise<void>;
  isSaving?: boolean;
};
export const EditGroupNameModal = ({
  initialName,
  onOpenChange,
  open,
  onSave,
  isSaving = false,
}: Props) => {
  const [name, setName] = useState(initialName);
  const { data: groups } = useGroups();
  const [error, setError] = useState("");
  const [saveError, setSaveError] = useState("");

  const isDisabled = useMemo(() => {
    if (trim(name) === initialName) return true;
    if (error !== "") return true;
    const trimmedName = trim(name);
    return trimmedName.length === 0;
  }, [name, initialName, error]);

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newName = e.target.value;
    const findGroup = groups?.find(
      (g) => g.name === trim(newName) && g.name !== initialName,
    );
    if (findGroup) {
      setError("This group already exists. Please choose another name.");
    } else {
      setError("");
    }
    setSaveError("");
    setName(newName);
  };

  const save = async () => {
    if (isDisabled || isSaving) return;
    setSaveError("");
    try {
      await onSave(trim(name));
    } catch (e) {
      setSaveError((e as Error).message);
    }
  };

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent maxWidthClass={"max-w-md"}>
        <ModalHeader
          title={"Rename Group"}
          description={"Set an easily identifiable name for your group."}
          color={"blue"}
        />

        <div className={"p-default flex flex-col gap-4"}>
          <div>
            <Input
              data-testid="group-name-input"
              placeholder={"e.g., Developers"}
              value={name}
              maxLength={100}
              autoFocus
              onChange={handleNameChange}
              onKeyDown={(e) => {
                if (e.key === "Enter") save();
              }}
              error={error}
            />
            {saveError && (
              <p className={"mt-2 text-sm !text-red-500"} role={"alert"}>
                {saveError}
              </p>
            )}
          </div>
        </div>

        <ModalFooter className={"items-center"} separator={false}>
          <div className={"flex gap-3 w-full justify-end"}>
            <ModalClose asChild={true}>
              <Button variant={"secondary"} className={"w-full"}>
                Cancel
              </Button>
            </ModalClose>

            <Button
              variant={"primary"}
              className={"w-full"}
              data-testid="save-group-name"
              onClick={save}
              disabled={isDisabled || isSaving}
              type={"submit"}
            >
              {isSaving ? "Saving..." : "Save"}
            </Button>
          </div>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};

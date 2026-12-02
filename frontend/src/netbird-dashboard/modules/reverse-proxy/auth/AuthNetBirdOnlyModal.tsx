// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import { Modal, ModalClose, ModalContent } from "@nb/components/modal/Modal";
import ModalHeader from "@nb/components/modal/ModalHeader";
import { PeerGroupSelector } from "@nb/components/PeerGroupSelector";
import { GradientFadedBackground } from "@nb/components/ui/GradientFadedBackground";
import { useState } from "react";
import { Group } from "@nb/interfaces/Group";
import Badge from "@nb/components/Badge";
import { CircleUser } from "lucide-react";
import { groupIds, groupsForIds, type NamedGroup } from "@/lib/proxyEditor";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groups: NamedGroup[];
  currentGroupIds: string[];
  isEnabled: boolean;
  onSave: (groupIds: string[]) => void;
  onRemove: () => void;
};

export default function AuthNetBirdOnlyModal({
  open,
  onOpenChange,
  groups: allGroups,
  currentGroupIds,
  isEnabled,
  onSave,
  onRemove,
}: Readonly<Props>) {
  const [groups, setGroups] = useState<Group[]>(() =>
    groupsForIds(currentGroupIds, allGroups),
  );
  const isEditing = isEnabled;

  const handleSave = () => {
    onOpenChange(false);
    onSave(groupIds(groups));
  };

  const handleRemove = () => {
    onOpenChange(false);
    onRemove();
  };

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent maxWidthClass="max-w-xl">
        <ModalHeader
          title="NetBird-Only Access"
          description="Reachable from peers in selected groups only."
        />

        <GradientFadedBackground />

        <div className="px-8">
          <PeerGroupSelector
            groups={allGroups}
            values={groups}
            onChange={setGroups}
            placeholder={
              <div className={"flex items-center gap-2"}>
                <Badge className={"py-[3px]"} variant={"gray-ghost"}>
                  <CircleUser size={12} />
                  Pick Groups
                </Badge>
                Select access groups...
              </div>
            }
            showPeerCounter={false}
            showResourceCounter={false}
          />
          <div className="flex gap-3 w-full justify-between mt-6">
            {isEditing ? (
              <>
                <Button variant="danger-text" data-testid="remove-netbird-only" onClick={handleRemove}>
                  Remove
                </Button>
                <div className="flex gap-3">
                  <ModalClose asChild>
                    <Button variant="secondary">Cancel</Button>
                  </ModalClose>
                  <Button
                    variant="primary"
                    onClick={handleSave}
                    disabled={groups.length === 0}
                    data-testid="submit-netbird-only"
                  >
                    Save
                  </Button>
                </div>
              </>
            ) : (
              <>
                <div />
                <div className="flex gap-3">
                  <ModalClose asChild>
                    <Button variant="secondary">Cancel</Button>
                  </ModalClose>
                  <Button
                    variant="primary"
                    onClick={handleSave}
                    disabled={groups.length === 0}
                    data-testid="submit-netbird-only"
                  >
                    Enable
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      </ModalContent>
    </Modal>
  );
}

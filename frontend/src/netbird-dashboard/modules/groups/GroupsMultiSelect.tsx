// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import FullTooltip from "@nb/components/FullTooltip";
import { DataTableMultiSelectPopup } from "@nb/components/table/DataTableMultiSelectPopup";
import { FolderGit2, Trash2 } from "lucide-react";
import { FailureList } from "@/components/groups/FailureList";
import { useConfirm } from "@/contexts/ConfirmContext";
import { useBulkDeleteGroups } from "@/lib/mutations";
import type { NbGroup } from "@/lib/types";

type Props = {
  selectedGroups?: NbGroup[];
  onCanceled?: () => void;
};

export const GroupsMultiSelect = ({
  selectedGroups = [],
  onCanceled,
}: Readonly<Props>) => {
  const confirm = useConfirm();
  const bulkDelete = useBulkDeleteGroups();
  const groupCount = selectedGroups.length;

  const deleteAllGroups = async () => {
    if (groupCount === 0) return;
    const ids = selectedGroups.map((group) => group.id);

    const choice = await confirm({
      title: `Delete ${groupCount} ${groupCount > 1 ? "Groups" : "Group"}?`,
      message: `${groupCount} selected ${
        groupCount > 1 ? "groups" : "group"
      } will be permanently removed from NetBird. This can't be undone.`,
      confirmText: "Delete",
    });
    if (!choice) return;

    try {
      const result = await bulkDelete.mutateAsync(ids);
      onCanceled?.();
      if (result?.failed?.length) {
        await confirm({
          title: `${result.failed.length} Couldn't Be Deleted`,
          message: <FailureList failed={result.failed} />,
          confirmText: "OK",
        });
      }
    } catch (error) {
      await confirm({
        title: "Delete Failed",
        message: (error as Error).message,
        confirmText: "OK",
      });
    }
  };

  return (
    <DataTableMultiSelectPopup
      selectedItems={selectedGroups}
      label={groupCount === 1 ? "Group selected" : "Groups selected"}
      onCanceled={onCanceled}
      icon={<FolderGit2 size={16} />}
      rightSide={
        <FullTooltip content={<span className={"text-xs"}>Delete All</span>}>
          <Button
            variant={"danger-outline"}
            size={"xs"}
            className={"!h-9 !w-9"}
            onClick={deleteAllGroups}
            disabled={bulkDelete.isPending}
            aria-label={"Delete selected groups"}
          >
            <Trash2 size={16} className={"shrink-0"} />
          </Button>
        </FullTooltip>
      }
    />
  );
};

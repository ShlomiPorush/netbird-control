// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@nb/components/DropdownMenu";
import { FolderIcon, MoreVertical, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  groupDeleteBlockedReason,
  groupDeleteMessage,
} from "@/components/groups/groupRules";
import { useConfirm } from "@/contexts/ConfirmContext";
import { useDeleteGroup } from "@/lib/mutations";
import type { NbGroup } from "@/lib/types";

type Props = {
  group: NbGroup;
  canDelete: boolean;
};

export default function GroupsActionCell({ group, canDelete }: Readonly<Props>) {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const deleteGroup = useDeleteGroup();
  const blockedReason = groupDeleteBlockedReason(group);

  const onDelete = async () => {
    const choice = await confirm({
      title: "Delete Group?",
      message: groupDeleteMessage(group),
      confirmText: "Delete",
    });
    if (!choice) return;
    try {
      await deleteGroup.mutateAsync(group.id);
    } catch (error) {
      await confirm({
        title: "Delete Failed",
        message: (error as Error).message,
        confirmText: "OK",
      });
    }
  };

  return (
    <div className={"flex justify-end pr-4 gap-3"}>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          asChild
          onClick={(e) => {
            e.stopPropagation();
            e.preventDefault();
          }}
        >
          <Button
            variant={"secondary"}
            className={"!px-3"}
            data-testid="group-actions"
            aria-label={`Actions for ${group.name}`}
          >
            <MoreVertical size={16} className={"shrink-0"} />
          </Button>
        </DropdownMenuTrigger>

        <DropdownMenuContent className="w-auto max-w-[260px]" align="end">
          <DropdownMenuItem
            onClick={() =>
              navigate("/groups/" + encodeURIComponent(group.id))
            }
          >
            <div className="flex gap-3 items-center">
              <FolderIcon size={14} className="shrink-0" />
              View Details
            </div>
          </DropdownMenuItem>

          {canDelete && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={onDelete}
                variant={"danger"}
                disabled={!!blockedReason || deleteGroup.isPending}
                data-testid="delete-group"
              >
                <div className="flex gap-3 items-center">
                  <Trash2 size={14} className="shrink-0" />
                  {blockedReason ? "Can't Delete" : "Delete"}
                </div>
              </DropdownMenuItem>
              {blockedReason && (
                <div
                  className={
                    "px-3 pb-2 text-xs leading-snug text-nb-gray-400"
                  }
                  data-testid="delete-group-reason"
                >
                  {blockedReason}
                </div>
              )}
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

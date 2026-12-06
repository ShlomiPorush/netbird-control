// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@nb/components/DropdownMenu";
import { MoreVertical, Trash2 } from "lucide-react";
import { userLabel, userStatus } from "@/components/users/userRules";
import { useConfirm } from "@/contexts/ConfirmContext";
import { useDeleteUser } from "@/lib/mutations";
import type { NbUser } from "@/lib/types";
import { UserResendInviteButton } from "@nb/modules/users/UserResendInviteButton";

type Props = {
  user: NbUser;
  canDelete: boolean;
};
export default function UserActionCell({ user, canDelete }: Readonly<Props>) {
  const confirm = useConfirm();
  const deleteUser = useDeleteUser();

  const openDeleteConfirm = async () => {
    const choice = await confirm({
      title: "Delete User?",
      message: `Deleting "${userLabel(user)}" will remove their devices and remove dashboard access. This action cannot be undone.`,
      confirmText: "Delete",
    });
    if (!choice) return;
    try {
      await deleteUser.mutateAsync(user.id);
    } catch (error) {
      await confirm({
        title: "Delete Failed",
        message: (error as Error).message,
        confirmText: "OK",
      });
    }
  };

  const canResend = userStatus(user).key === "invited";

  return (
    <div className={"flex justify-end pr-4 items-center gap-2"}>
      {canResend && (
        <UserResendInviteButton userId={user.id} email={user.email} />
      )}
      {canDelete && (
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger
            asChild={true}
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
            }}
          >
            <Button
              variant={"secondary"}
              className={"!px-3"}
              aria-label={"User actions"}
              data-testid={"user-actions"}
              disabled={deleteUser.isPending}
            >
              <MoreVertical size={16} className={"shrink-0"} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className={"w-auto"} align={"end"}>
            <DropdownMenuItem
              onClick={(e) => {
                e.stopPropagation();
                openDeleteConfirm();
              }}
              variant={"danger"}
              data-testid={"delete-user"}
            >
              <div className={"flex gap-3 items-center"}>
                <Trash2 size={14} className={"shrink-0"} />
                Delete
              </div>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}

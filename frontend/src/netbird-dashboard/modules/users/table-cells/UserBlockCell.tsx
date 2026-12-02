// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import { ToggleSwitch } from "@nb/components/ToggleSwitch";
import { useConfirm } from "@/contexts/ConfirmContext";
import { useSetUserBlocked } from "@/lib/mutations";
import type { UserDetail } from "@/lib/types";

type Props = {
  user: UserDetail;
};
export default function UserBlockCell({ user }: Props) {
  const confirm = useConfirm();
  const setBlocked = useSetUserBlocked();

  const isChecked = !!user.is_blocked;

  const update = async (blocked: boolean) => {
    const name = user.name || user.email || "User";

    const choice = await confirm(
      blocked
        ? {
            title: `Block '${name}'?`,
            message:
              "This action will immediately revoke the user's access and disconnect all of their active peers.",
            confirmText: "Block",
          }
        : {
            title: `Unblock '${name}'?`,
            message: `${name} will be able to sign in again.`,
            confirmText: "Unblock",
            danger: false,
          },
    );
    if (!choice) return;

    try {
      await setBlocked.mutateAsync({ id: user.id, blocked });
    } catch (error) {
      await confirm({
        title: "Action Failed",
        message: (error as Error).message,
        confirmText: "OK",
      });
    }
  };

  return (
    <div className={"flex"}>
      <ToggleSwitch
        disabled={setBlocked.isPending}
        variant={"red"}
        checked={isChecked}
        size={"small"}
        aria-label={isChecked ? "Unblock User" : "Block User"}
        onClick={() => update(!isChecked)}
      />
    </div>
  );
}

// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import { Trash2 } from "lucide-react";
import { useConfirm } from "@/contexts/ConfirmContext";
import { useDeletePostureCheck } from "@/lib/mutations";
import type { PostureCheck } from "@/lib/types";

type Props = {
  check: PostureCheck;
};
export const PostureCheckActionCell = ({ check }: Props) => {
  const confirm = useConfirm();
  const deleteCheck = useDeletePostureCheck();

  const handleDelete = async () => {
    const choice = await confirm({
      title: "Delete posture check",
      message: `Delete “${check.name}”? It will be removed from any Access Profile that uses it.`,
      confirmText: "Delete",
    });
    if (!choice) return;
    try {
      await deleteCheck.mutateAsync(check.id);
    } catch (e) {
      await confirm({
        title: "Delete failed",
        message: (e as Error).message,
        confirmText: "OK",
      });
    }
  };

  return (
    <div
      className={"flex justify-end pr-4"}
      onClick={(e) => e.stopPropagation()}
    >
      <Button
        variant={"danger-outline"}
        size={"sm"}
        onClick={() => void handleDelete()}
        disabled={deleteCheck.isPending}
        data-testid={"posture-delete"}
        aria-label={`Delete ${check.name}`}
      >
        <Trash2 size={16} />
        Delete
      </Button>
    </div>
  );
};

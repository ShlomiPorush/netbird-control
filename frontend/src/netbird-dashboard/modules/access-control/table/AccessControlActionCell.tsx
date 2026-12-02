// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@nb/components/DropdownMenu";
import { Copy, MoreVertical, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import type { PolicyRow } from "@/components/policies/policyRules";
import { useConfirm } from "@/contexts/ConfirmContext";
import { useDeletePolicy } from "@/lib/mutations";

type Props = {
  row: PolicyRow;
  onEdit: () => void;
  onDuplicate: () => void;
};

export default function AccessControlActionCell({
  row,
  onEdit,
  onDuplicate,
}: Readonly<Props>) {
  const confirm = useConfirm();
  const deletePolicy = useDeletePolicy();
  const [open, setOpen] = useState(false);

  const handleDelete = async () => {
    const choice = await confirm({
      title: "Delete policy?",
      message: `"${row.name || row.id}" will be permanently removed from NetBird. Peers relying on it will lose the access it granted. This can't be undone.`,
      confirmText: "Delete",
    });
    if (!choice) return;
    try {
      await deletePolicy.mutateAsync(row.id);
    } catch (e) {
      await confirm({
        title: "Delete failed",
        message: (e as Error).message,
        confirmText: "OK",
      });
    }
  };

  return (
    <div className={"flex justify-end pr-4"} onClick={(e) => e.stopPropagation()}>
      <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger
          asChild={true}
          onClick={(e) => {
            e.stopPropagation();
          }}
        >
          <Button
            variant={"secondary"}
            className={"!px-3"}
            aria-label={`Actions for ${row.name || "this policy"}`}
            data-testid={"policy-actions"}
            disabled={deletePolicy.isPending}
          >
            <MoreVertical size={16} className={"shrink-0"} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className={"w-auto"} align={"end"}>
          <DropdownMenuItem
            onClick={() => {
              setOpen(false);
              onEdit();
            }}
            data-testid={"edit-policy"}
          >
            <div className={"flex gap-3 items-center"}>
              <Pencil size={14} className={"shrink-0"} />
              Edit
            </div>
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => {
              setOpen(false);
              onDuplicate();
            }}
            data-testid={"duplicate-policy"}
          >
            <div className={"flex gap-3 items-center"}>
              <Copy size={14} className={"shrink-0"} />
              Duplicate
            </div>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => {
              setOpen(false);
              void handleDelete();
            }}
            variant={"danger"}
            data-testid={"delete-policy"}
          >
            <div className={"flex gap-3 items-center"}>
              <Trash2 size={14} className={"shrink-0"} />
              Delete
            </div>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

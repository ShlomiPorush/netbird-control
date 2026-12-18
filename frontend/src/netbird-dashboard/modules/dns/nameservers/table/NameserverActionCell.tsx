// Modified by netbird-control on 2026-12-18. See NOTICE.md.
import Button from "@nb/components/Button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@nb/components/DropdownMenu";
import { MoreVertical, PowerIcon, Trash2 } from "lucide-react";
import { useIsMutating } from "@tanstack/react-query";
import { useState } from "react";
import { NameserverGroup } from "@nb/interfaces/Nameserver";
import { useConfirm } from "@/contexts/ConfirmContext";
import {
  NAMESERVER_WRITE_KEY,
  useDeleteNameserver,
  useSaveNameserver,
} from "@/lib/mutations";

type Props = {
  ns: NameserverGroup;
};
export default function NameserverActionCell({ ns }: Readonly<Props>) {
  const confirm = useConfirm();
  const save = useSaveNameserver();
  const remove = useDeleteNameserver();
  const [open, setOpen] = useState(false);
  const busy = useIsMutating({ mutationKey: NAMESERVER_WRITE_KEY }) > 0;

  const report = (title: string, e: unknown) =>
    confirm({ title, message: (e as Error).message, confirmText: "OK", danger: false });

  const handleToggle = async () => {
    if (!ns.id) return;
    try {
      await save.mutateAsync({
        id: ns.id,
        payload: {
          name: ns.name,
          description: ns.description,
          nameservers: ns.nameservers.map(({ id, ...item }) => item),
          enabled: !ns.enabled,
          groups: ns.groups,
          primary: ns.primary,
          domains: ns.domains,
          search_domains_enabled: ns.search_domains_enabled,
        },
      });
    } catch (e) {
      await report(ns.enabled ? "Disable Failed" : "Enable Failed", e);
    }
  };

  const openConfirm = async () => {
    if (!ns.id) return;
    const choice = await confirm({
      title: `Delete '${ns.name}'?`,
      message:
        "Are you sure you want to delete this nameserver? This action cannot be undone.",
      confirmText: "Delete",
    });
    if (!choice) return;
    try {
      await remove.mutateAsync(ns.id);
    } catch (e) {
      await report("Delete Failed", e);
    }
  };

  return (
    <div className={"flex justify-end pr-4"}>
      <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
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
            aria-label={"Nameserver actions"}
            data-testid={"nameserver-actions"}
          >
            <MoreVertical size={16} className={"shrink-0"} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className={"w-auto"} align={"end"}>
          <DropdownMenuItem
            onClick={() => {
              setOpen(false);
              void handleToggle();
            }}
            disabled={busy}
            data-testid="nameserver-active-toggle"
          >
            <div className={"flex gap-3 items-center"}>
              <PowerIcon size={14} className={"shrink-0"} />
              {ns.enabled ? "Disable" : "Enable"}
            </div>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => void openConfirm()}
            disabled={busy}
            variant={"danger"}
            data-testid="delete-nameserver"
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

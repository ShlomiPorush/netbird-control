// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@nb/components/DropdownMenu";
import { MoreVertical, PowerIcon, SquarePenIcon, Trash2 } from "lucide-react";
import { useState } from "react";
import type { ProxyService } from "@/lib/types";

export type ReverseProxyRowActions = {
  onEdit: (service: ProxyService, tab?: "auth" | "access-control") => void;
  onToggle: (service: ProxyService) => void;
  onDelete: (service: ProxyService) => void;
};

type Props = {
  reverseProxy: ProxyService;
  actions: ReverseProxyRowActions;
};

export default function ReverseProxyActionCell({
  reverseProxy,
  actions,
}: Readonly<Props>) {
  const [open, setOpen] = useState(false);

  return (
    <div className={"flex justify-end pr-4"}>
      <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger
          asChild={true}
          data-testid="service-actions"
          onClick={(e) => {
            e.stopPropagation();
            e.preventDefault();
          }}
        >
          <Button
            variant={"secondary"}
            className={"!px-3"}
            aria-label={"Service actions"}
          >
            <MoreVertical size={16} className={"shrink-0"} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-auto" align="end">
          <DropdownMenuItem
            data-testid="edit-service"
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
              actions.onEdit(reverseProxy);
            }}
          >
            <div className={"flex gap-3 items-center"}>
              <SquarePenIcon size={14} className={"shrink-0"} />
              Edit
            </div>
          </DropdownMenuItem>

          <DropdownMenuItem
            data-testid="disable-service"
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
              actions.onToggle(reverseProxy);
            }}
          >
            <div className={"flex gap-3 items-center"}>
              <PowerIcon size={14} className={"shrink-0"} />
              {reverseProxy.enabled ? "Disable" : "Enable"}
            </div>
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuItem
            data-testid="delete-service"
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
              actions.onDelete(reverseProxy);
            }}
            variant={"danger"}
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

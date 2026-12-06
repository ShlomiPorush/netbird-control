// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@nb/components/DropdownMenu";
import { EyeIcon, MoreVertical, PencilLineIcon, Trash2 } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { networkHref } from "@/components/networks/networkRules";
import type { Network } from "@/lib/types";

type Props = {
  network: Network;
  onEdit?: () => void;
  onDelete?: () => void;
};
export default function NetworkActionCell({
  network,
  onEdit,
  onDelete,
}: Readonly<Props>) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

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
            data-testid="network-actions"
            aria-label={`Actions for ${network.name || network.id}`}
          >
            <MoreVertical size={16} className={"shrink-0"} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-auto" align="end">
          <DropdownMenuItem
            onClick={() => {
              setOpen(false);
              navigate(networkHref(network.id));
            }}
            data-testid="view-network-details"
          >
            <div className={"flex gap-3 items-center"}>
              <EyeIcon size={14} className={"shrink-0"} />
              Open Network
            </div>
          </DropdownMenuItem>
          {onEdit && (
            <DropdownMenuItem
              onClick={() => {
                setOpen(false);
                onEdit();
              }}
              data-testid="edit-network"
            >
              <div className={"flex gap-3 items-center"}>
                <PencilLineIcon size={14} className={"shrink-0"} />
                Edit Network
              </div>
            </DropdownMenuItem>
          )}

          {onDelete && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => {
                  setOpen(false);
                  onDelete();
                }}
                variant={"danger"}
              >
                <div className={"flex gap-3 items-center"}>
                  <Trash2 size={14} className={"shrink-0"} />
                  Delete Network
                </div>
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

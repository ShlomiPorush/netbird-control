// Modified by netbird-control on 2026-12-18. See NOTICE.md.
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
import { DNSZone } from "@nb/interfaces/DNS";
import { useDNSZones } from "@nb/modules/dns/zones/DNSZonesProvider";

type Props = {
  zone: DNSZone;
};

export const DNSZonesActionCell = ({ zone }: Props) => {
  const { busy, openZoneModal, deleteZone, changeZone } = useDNSZones();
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
            aria-label={"Zone actions"}
            data-testid="dns-zone-actions"
          >
            <MoreVertical size={16} className={"shrink-0"} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-auto" align="end">
          <DropdownMenuItem
            onClick={() => openZoneModal(zone)}
            disabled={busy}
            data-testid="edit-dns-zone"
          >
            <div className={"flex gap-3 items-center"}>
              <SquarePenIcon size={14} className={"shrink-0"} />
              Edit
            </div>
          </DropdownMenuItem>

          <DropdownMenuItem
            onClick={() => {
              setOpen(false);
              void changeZone(
                zone,
                { enabled: !zone.enabled },
                zone.enabled ? "Disable Failed" : "Enable Failed",
              );
            }}
            disabled={busy}
            data-testid="dns-zone-active-toggle"
          >
            <div className={"flex gap-3 items-center"}>
              <PowerIcon size={14} className={"shrink-0"} />
              {zone.enabled ? "Disable" : "Enable"}
            </div>
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuItem
            onClick={() => void deleteZone(zone)}
            variant={"danger"}
            disabled={busy}
            data-testid="delete-dns-zone"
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
};
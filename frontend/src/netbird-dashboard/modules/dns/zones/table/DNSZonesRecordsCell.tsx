// Modified by netbird-control on 2026-12-18. See NOTICE.md.
import Badge from "@nb/components/Badge";
import Button from "@nb/components/Button";
import { GlobeIcon, PlusCircle } from "lucide-react";
import * as React from "react";
import { usePermissions } from "@nb/contexts/PermissionsProvider";
import { DNSZone } from "@nb/interfaces/DNS";
import { useDNSZones } from "@nb/modules/dns/zones/DNSZonesProvider";

type Props = {
  zone: DNSZone;
};

export const DNSZonesRecordsCell = ({ zone }: Props) => {
  const { permission } = usePermissions();
  const { openRecordModal } = useDNSZones();

  const recordsCount = zone?.records?.length ?? 0;

  return (
    <div className={"flex gap-3"}>
      {recordsCount > 0 && (
        <Badge
          variant={"gray"}
          useHover={true}
          className={"cursor-pointer"}
          onClick={() => void 0}
          data-testid="dns-zone-records-count"
        >
          <GlobeIcon size={12} />
          <div>
            <span className={"font-medium text-xs"}>{recordsCount}</span>
          </div>
        </Badge>
      )}

      <Button
        size={"xs"}
        variant={"secondary"}
        className={"!px-3"}
        onClick={() => openRecordModal(zone)}
        disabled={!permission?.dns?.create}
        data-testid="add-dns-record"
      >
        <PlusCircle size={12} />
        Add
      </Button>
    </div>
  );
};

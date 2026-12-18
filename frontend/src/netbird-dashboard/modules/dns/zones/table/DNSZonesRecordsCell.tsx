// Modified by netbird-control on 2026-12-18. See NOTICE.md.
import Badge from "@nb/components/Badge";
import Button from "@nb/components/Button";
import { GlobeIcon, PlusCircle } from "lucide-react";
import { DNSZone } from "@nb/interfaces/DNS";
import { useDNSZones } from "@nb/modules/dns/zones/DNSZonesProvider";

type Props = {
  zone: DNSZone;
};

export const DNSZonesRecordsCell = ({ zone }: Props) => {
  const { busy, openRecordModal } = useDNSZones();

  const recordsCount = zone?.records?.length ?? 0;

  return (
    <div className={"flex gap-3"}>
      {recordsCount > 0 && (
        <button
          type={"button"}
          aria-label={`Show or hide the ${recordsCount} records of ${zone.domain}`}
          className={"rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-nb-gray-500"}
          data-testid="dns-zone-records-count"
        >
          <Badge variant={"gray"} useHover={true} className={"cursor-pointer"}>
            <GlobeIcon size={12} />
            <div>
              <span className={"font-medium text-xs"}>{recordsCount}</span>
            </div>
          </Badge>
        </button>
      )}

      <Button
        size={"xs"}
        variant={"secondary"}
        className={"!px-3"}
        onClick={() => openRecordModal(zone)}
        disabled={busy}
        data-testid="add-dns-record"
      >
        <PlusCircle size={12} />
        Add
      </Button>
    </div>
  );
};

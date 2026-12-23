// Modified by netbird-control on 2026-12-18. See NOTICE.md.
import Button from "@nb/components/Button";
import { PenSquare, Trash2 } from "lucide-react";
import { DNSRecord } from "@nb/interfaces/DNS";
import { useDNSZones } from "@nb/modules/dns/zones/DNSZonesProvider";
import { useDNSZone } from "@nb/modules/dns/zones/records/DNSRecordsTable";

type Props = {
  record: DNSRecord;
};

export const DNSRecordActionCell = ({ record }: Props) => {
  const { busy, deleteRecord, openRecordModal } = useDNSZones();
  const zone = useDNSZone();

  return (
    <div className={"flex justify-end pr-4"}>
      <Button
        variant={"default-outline"}
        size={"sm"}
        onClick={() => openRecordModal(zone, record)}
        disabled={busy}
        data-testid="edit-dns-record"
      >
        <PenSquare size={16} />
        Edit
      </Button>
      <Button
        variant={"danger-outline"}
        size={"sm"}
        onClick={() => void deleteRecord(zone, record)}
        disabled={busy}
        data-testid="delete-dns-record"
      >
        <Trash2 size={16} />
        Delete
      </Button>
    </div>
  );
};

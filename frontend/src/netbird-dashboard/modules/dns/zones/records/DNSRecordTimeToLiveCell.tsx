// Modified by netbird-control on 2026-12-18. See NOTICE.md.
import { ClockIcon } from "lucide-react";
import * as React from "react";
import { DNSRecord } from "@nb/interfaces/DNS";
import { getTTLLabel } from "@nb/modules/dns/zones/DNSRecordModal";

type Props = {
  record: DNSRecord;
};

export const DNSRecordTimeToLiveCell = ({ record }: Props) => {
  return (
    <div
      className={
        "flex items-center whitespace-nowrap gap-2 text-nb-gray-300 dark:text-neutral-300 hover:text-nb-gray-100 dark:hover:text-neutral-100 transition-all py-2 px-3 rounded-md"
      }
    >
      <ClockIcon size={14} />
      {getTTLLabel(record.ttl)}
    </div>
  );
};

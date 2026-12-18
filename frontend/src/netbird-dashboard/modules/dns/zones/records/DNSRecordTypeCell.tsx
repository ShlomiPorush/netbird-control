// Modified by netbird-control on 2026-12-18. See NOTICE.md.
import Badge from "@nb/components/Badge";
import * as React from "react";
import { DNSRecord } from "@nb/interfaces/DNS";

type Props = {
  record: DNSRecord;
};

export const DNSRecordTypeCell = ({ record }: Props) => {
  return (
    <div className={"flex"}>
      <Badge
        variant={"gray"}
        className={"uppercase tracking-wider font-medium"}
      >
        {record.type}
      </Badge>
    </div>
  );
};

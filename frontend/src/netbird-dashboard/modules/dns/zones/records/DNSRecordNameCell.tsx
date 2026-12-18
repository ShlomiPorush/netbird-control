// Modified by netbird-control on 2026-12-18. See NOTICE.md.
import CopyToClipboardText from "@nb/components/CopyToClipboardText";
import TextWithTooltip from "@nb/components/ui/TextWithTooltip";
import * as React from "react";
import { DNSRecord } from "@nb/interfaces/DNS";

type Props = {
  record: DNSRecord;
};

export const DNSRecordNameCell = ({ record }: Props) => {
  return (
    <div className="flex flex-col gap-0 text-nb-gray-300 dark:text-neutral-300 font-light min-w-0">
      <CopyToClipboardText className={"min-w-0"}>
        <TextWithTooltip
          text={record.name}
          className={"font-normal"}
          fluid={true}
        />
      </CopyToClipboardText>
    </div>
  );
};

// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import { cn, formatBytes } from "@nb/utils/helpers";
import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";
import EmptyRow from "@nb/modules/common-table-rows/EmptyRow";
import type { ProxyAccessLog } from "@/lib/types";

type Props = {
  event: ProxyAccessLog;
};

export const ReverseProxyEventsBytesCell = ({ event }: Props) => {
  if (!event.bytes_download && !event.bytes_upload) return <EmptyRow />;

  return (
    <div className={"flex flex-col text-xs gap-1 text-nb-gray-300 font-medium"}>
      <div className={"flex gap-2 items-center whitespace-nowrap"}>
        <ArrowDownIcon size={15} className={cn("text-sky-400")} />
        <span className="sr-only">Download:</span>
        {formatBytes(event.bytes_download ?? 0)}
      </div>
      <div className={"flex gap-2 items-center whitespace-nowrap"}>
        <ArrowUpIcon size={15} className={cn("text-netbird")} />
        <span className="sr-only">Upload:</span>
        {formatBytes(event.bytes_upload ?? 0)}
      </div>
    </div>
  );
};

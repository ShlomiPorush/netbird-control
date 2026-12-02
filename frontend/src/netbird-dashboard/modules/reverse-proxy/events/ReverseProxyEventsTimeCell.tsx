// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import { cn } from "@nb/utils/helpers";
import EmptyRow from "@nb/modules/common-table-rows/EmptyRow";
import { formatTimestamp } from "@/lib/logfmt";

type Props = {
  timestamp?: string;
  className?: string;
};

export const ReverseProxyEventsTimeCell = ({ timestamp, className }: Props) => {
  if (!timestamp) return <EmptyRow className={"px-3"} />;
  const formatted = formatTimestamp(timestamp);
  const cut = formatted.lastIndexOf(", ");
  const date = cut > 0 ? formatted.slice(0, cut) : formatted;
  const time = cut > 0 ? formatted.slice(cut + 2) : "";
  return (
    <div className={cn("w-full flex flex-col gap-1 min-w-[120px]", className)}>
      <div
        className={cn(
          "flex-col flex whitespace-nowrap",
          "text-nb-gray-300 dark:text-neutral-300 hover:text-nb-gray-100 dark:hover:text-neutral-100 py-2 px-3 rounded-md cursor-default",
        )}
      >
        <span className={"text-nb-gray-200 flex gap-2 items-center"}>
          {date}
        </span>
        {time && <span className={"text-nb-gray-400"}>{time}</span>}
      </div>
    </div>
  );
};

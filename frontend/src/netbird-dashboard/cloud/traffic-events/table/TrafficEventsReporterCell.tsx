// Modified by netbird-control on 2026-12-03. See NOTICE.md.
import TextWithTooltip from "@nb/components/ui/TextWithTooltip";
import { cn } from "@nb/utils/helpers";
import { Link } from "react-router-dom";
import EmptyRow from "@nb/modules/common-table-rows/EmptyRow";
import { routerOf, type TrafficRow } from "@/lib/trafficEvents";

type Props = {
  event: TrafficRow;
};

export const TrafficEventsReporterCell = ({ event }: Props) => {
  const router = routerOf(event);

  if (!router)
    return (
      <div title={event.reporter_id || undefined}>
        <EmptyRow />
      </div>
    );

  const body = (
    <div className={"flex flex-col min-w-0 text-nb-gray-300 dark:text-neutral-300"}>
      <div className={"font-medium flex gap-2 items-center justify-start"}>
        <TextWithTooltip text={router.name || "Unknown"} maxChars={25} />
      </div>
      {router.email && (
        <div className={"text-nb-gray-400 font-light truncate"}>
          {router.email}
        </div>
      )}
    </div>
  );

  const className = cn(
    "flex shrink-0 items-center gap-2.5 text-left py-[0.35rem] pl-2 pr-3 rounded-md group/machine",
    router.peerId && "hover:bg-nb-gray-920 cursor-pointer",
  );

  return router.peerId ? (
    <Link
      to={`/peers/${encodeURIComponent(router.peerId)}`}
      className={className}
      onClick={(e) => e.stopPropagation()}
      data-router-link
    >
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
};

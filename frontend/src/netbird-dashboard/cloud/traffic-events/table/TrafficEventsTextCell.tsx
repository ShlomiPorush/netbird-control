// Modified by netbird-control on 2026-12-03. See NOTICE.md.
import { cn } from "@nb/utils/helpers";
import { useMemo } from "react";
import {
  getTrafficEventCounts,
  TrafficEventType,
} from "@nb/cloud/traffic-events/interfaces/TrafficEvent";
import { TrafficEventDescription } from "@nb/cloud/traffic-events/table/TrafficEventDescription";
import type { TrafficRow } from "@/lib/trafficEvents";

type Props = {
  event: TrafficRow;
  expanded?: boolean;
  isSubRow?: boolean;
};

export const TrafficEventsTextCell = ({
  event,
  expanded = false,
  isSubRow = false,
}: Props) => {
  const trafficEvent = useMemo(() => {
    const start = event.events?.find(
      (e) => e.type === TrafficEventType.CONNECTED,
    );
    const fallback = event.events?.find(
      (e) => e.type !== TrafficEventType.CONNECTED,
    );
    if (!start) return fallback;
    return start;
  }, [event]);

  const { isAggregated, drops } = getTrafficEventCounts(event);
  const hasPolicy = !!event.policy?.id;
  const isExpandable = isAggregated
    ? hasPolicy
    : event.events?.length > 1;
  const isAggregatedBlocked = isAggregated && drops > 0;
  const showLine = (isExpandable && expanded) || isSubRow;

  return (
    trafficEvent && (
      <div
        className={cn(
          "flex items-start gap-3 py-1.5 relative px-2",
          isSubRow && "pl-6",
        )}
        data-traffic-row={isSubRow ? "event" : "flow"}
      >
        {showLine && (
          <div
            className={cn(
              "absolute left-0 w-[2px] h-full z-0 ml-[11px]",
              isSubRow ? "-top-3 h-[calc(100%+1.5rem)]" : "top-0 mt-[20px]",
              "bg-nb-gray-700",
            )}
          ></div>
        )}

        <span
          className={cn(
            "h-2 w-2 rounded-full shrink-0 mt-[3.5px] mr-0.5 relative z-[1]",
            trafficEvent.type === TrafficEventType.STOPPED && "bg-nb-gray-700",
            trafficEvent.type === TrafficEventType.BLOCKED && "bg-red-500",
            trafficEvent.type === TrafficEventType.CONNECTED && "bg-green-500",
            trafficEvent.type === TrafficEventType.UNKNOWN && "bg-nb-gray-500",
            isAggregated && (isAggregatedBlocked ? "bg-red-500" : "bg-green-500"),
          )}
        ></span>
        <TrafficEventDescription
          event={event}
          type={trafficEvent?.type}
          showCaret={isExpandable}
          expanded={expanded}
        />
      </div>
    )
  );
};

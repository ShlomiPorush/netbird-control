// Modified by netbird-control on 2026-12-03. See NOTICE.md.
import { cn } from "@nb/utils/helpers";
import dayjs from "dayjs";
import { ChevronDownIcon, ChevronUpIcon } from "lucide-react";
import * as React from "react";
import { useMemo } from "react";
import {
  getTrafficEventCounts,
  TrafficEventDirection,
  type TrafficEventMachine,
  TrafficEventMachineType,
  TrafficEventType,
} from "@nb/cloud/traffic-events/interfaces/TrafficEvent";
import { getTrafficEventTypeText } from "@nb/cloud/traffic-events/TrafficEventsTable";
import { stripZeroPort } from "@nb/cloud/traffic-events/utils/parseAddress";
import { appTrafficSentence } from "@/components/logs/AppTrafficSentence";
import { formatTimestamp } from "@/lib/logfmt";
import {
  describesNeutrally,
  flowHead,
  neutralTrafficVerb,
  trafficKind,
  type TrafficRow,
} from "@/lib/trafficEvents";

type Props = {
  event: TrafficRow;
  type: TrafficEventType;
  timestamp?: string;
  count?: number;
  showCaret?: boolean;
  expanded?: boolean;
};

const isResource = (m: TrafficEventMachine) => {
  return m.type !== TrafficEventMachineType.PEER;
};

const getNamePrefix = (m: TrafficEventMachine) => {
  switch (m.type) {
    case TrafficEventMachineType.PEER:
      return "Peer ";
    case TrafficEventMachineType.ROUTE:
      return "Route ";
    case TrafficEventMachineType.UNKNOWN:
      return "";
    default:
      return "Resource ";
  }
};

export const TrafficEventDescription = ({
  event,
  type,
  timestamp,
  count = 0,
  showCaret = false,
  expanded = false,
}: Props) => {
  const routerName = <Mark>{event.reporterName || "Unknown"}</Mark>;

  const { isAggregated } = getTrafficEventCounts(event);
  const eventWindow = useMemo(() => {
    if (!event.window_start || !event.window_end) return undefined;
    const first = dayjs(event.window_start);
    const last = dayjs(event.window_end);
    if (!first.isValid() || !last.isValid()) return undefined;
    if (first.isSame(last)) return undefined;
    return { first, last };
  }, [event.window_start, event.window_end]);

  const info = useMemo(() => {
    const isP2P = trafficKind(event) === "p2p";
    const isInbound = event.direction === TrafficEventDirection.INGRESS;
    const isOutbound = event.direction === TrafficEventDirection.EGRESS;
    const isStarted = type === TrafficEventType.CONNECTED;
    const isStopped = type === TrafficEventType.STOPPED;
    const isBlocked = type === TrafficEventType.BLOCKED;
    const isDestinationAResource = isResource(event.destination);
    const sourceAddress = stripZeroPort(event.source.address);
    const destinationAddress = stripZeroPort(event.destination.address);
    const sourceName = (
      <>
        {getNamePrefix(event.source)}
        <Mark>{event.source.name || sourceAddress || "Unknown"}</Mark>
      </>
    );
    const destinationName = (
      <>
        {getNamePrefix(event.destination)}
        <Mark>{event.destination.name || destinationAddress || "Unknown"}</Mark>
      </>
    );

    return {
      isP2P,
      isInbound,
      isOutbound,
      isStarted,
      isStopped,
      isBlocked,
      isDestinationAResource,
      sourceName,
      destinationName,
      type,
    };
  }, [event, type]);

  const aggregatedMessage = () => {
    const { starts, ends, drops } = getTrafficEventCounts(event);
    const connections = (n: number) =>
      `${n.toLocaleString()} ${n === 1 ? "connection" : "connections"}`;

    const joinClauses = (clauses: string[]) =>
      clauses.map((clause, index) => (
        <React.Fragment key={clause}>
          {index > 0 && (index === clauses.length - 1 ? " and " : ", ")}
          {clause}
        </React.Fragment>
      ));

    const startVerb = info.isInbound ? "accepted" : "started";
    const initiated = [
      starts > 0 && `${startVerb} ${connections(starts)}`,
      ends > 0 && `ended ${connections(ends)}`,
    ].filter(Boolean) as string[];

    const sentences: React.ReactNode[] = [];
    if (initiated.length > 0) {
      sentences.push(
        info.isInbound ? (
          <>
            {info.destinationName} {joinClauses(initiated)} from{" "}
            {info.sourceName}
          </>
        ) : (
          <>
            {info.sourceName} {joinClauses(initiated)} to {info.destinationName}
          </>
        ),
      );
    }
    if (drops > 0) {
      sentences.push(
        <>
          {info.sourceName} got blocked {drops.toLocaleString()}{" "}
          {drops === 1 ? "time" : "times"} trying to connect to{" "}
          {info.destinationName}
        </>,
      );
    }

    return (
      <>
        {sentences.map((sentence, index) => (
          <React.Fragment key={index}>
            {index > 0 && ". "}
            {sentence}
          </React.Fragment>
        ))}
      </>
    );
  };

  const getMessage = () => {
    const headRow = flowHead(event).row;
    const appSentence =
      headRow && appTrafficSentence(headRow, (text) => <Mark>{text}</Mark>);
    if (appSentence) return appSentence;

    if (isAggregated) return aggregatedMessage();

    if (describesNeutrally(event)) {
      return (
        <>
          {info.sourceName} {neutralTrafficVerb(type)} {info.destinationName}
        </>
      );
    }

    if (
      info.isP2P &&
      info.isOutbound &&
      info.isStarted &&
      info.isDestinationAResource
    ) {
      return (
        <>
          {info.sourceName} requested connection to {info.destinationName}
        </>
      );
    }

    if (
      info.isP2P &&
      info.isOutbound &&
      info.isStopped &&
      info.isDestinationAResource
    ) {
      return (
        <>
          {info.sourceName} stopped connection to {info.destinationName}
        </>
      );
    }

    if (
      !info.isP2P &&
      info.isInbound &&
      info.isStarted &&
      info.isDestinationAResource
    ) {
      return (
        <>
          Routing peer {routerName} received connection to{" "}
          {info.destinationName} from {info.sourceName}
        </>
      );
    }

    if (
      !info.isP2P &&
      info.isOutbound &&
      info.isStarted &&
      info.isDestinationAResource
    ) {
      return (
        <>
          Routing peer {routerName} started routing to {info.destinationName}{" "}
          from {info.sourceName}
        </>
      );
    }

    if (
      !info.isP2P &&
      info.isOutbound &&
      info.isStopped &&
      info.isDestinationAResource
    ) {
      return (
        <>
          Routing peer {routerName} stopped routing to {info.destinationName}{" "}
          from {info.sourceName}
        </>
      );
    }

    if (
      !info.isP2P &&
      info.isInbound &&
      info.isStopped &&
      info.isDestinationAResource
    ) {
      return (
        <>
          Routing peer {routerName} stopped connection to {info.destinationName}{" "}
          from {info.sourceName}
        </>
      );
    }

    if (
      !info.isP2P &&
      info.isDestinationAResource &&
      info.isBlocked &&
      info.isOutbound
    ) {
      return <>Connection to {info.destinationName} was blocked</>;
    }

    if (
      !info.isP2P &&
      info.isDestinationAResource &&
      info.isBlocked &&
      info.isInbound
    ) {
      return (
        <>
          Routing peer {routerName} blocked connection to {info.destinationName}
        </>
      );
    }

    if (info.isP2P && info.isOutbound && info.isStarted) {
      return (
        <>
          {info.sourceName} requested P2P connection to {info.destinationName}
        </>
      );
    }

    if (info.isP2P && info.isInbound && info.isStarted) {
      return (
        <>
          {info.destinationName} received P2P connection from {info.sourceName}
        </>
      );
    }

    if (info.isP2P && info.isOutbound && info.isStopped) {
      return (
        <>
          {info.sourceName} stopped P2P connection to {info.destinationName}
        </>
      );
    }

    if (info.isP2P && info.isInbound && info.isStopped) {
      return (
        <>
          {info.destinationName} stopped P2P connection from {info.sourceName}
        </>
      );
    }

    if (info.isP2P && info.isOutbound && info.isBlocked) {
      return (
        <>
          {info.sourceName} blocked P2P connection to {info.destinationName}
        </>
      );
    }

    if (info.isP2P && info.isInbound && info.isBlocked) {
      return (
        <>
          {info.destinationName} blocked P2P connection from {info.sourceName}
        </>
      );
    }

    return (
      <>{getTrafficEventTypeText(info.type, info.isP2P, event.direction)}</>
    );
  };

  return (
    <div>
      <div className={"flex items-center mb-1.5 gap-2"}>
        <span className={"text-xs text-nb-gray-300 block"}>
          {isAggregated && eventWindow ? (
            <span>
              {eventWindow.first.format("MMM D, YYYY [at] h:mm A")} &ndash;{" "}
              {eventWindow.last.format(
                eventWindow.first.isSame(eventWindow.last, "day")
                  ? "h:mm A"
                  : "MMM D, h:mm A",
              )}
            </span>
          ) : (
            <span>{formatTimestamp(timestamp)}</span>
          )}
        </span>
        {count > 0 && (
          <span
            className={
              "inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-netbird/15 text-netbird text-[0.65rem] font-bold"
            }
            data-testid={"traffic-flow-count"}
          >
            {count}
          </span>
        )}
      </div>
      <div
        className={cn(
          "text-nb-gray-250 text-sm md:min-w-[22rem] max-w-[23rem] font-light",
        )}
      >
        {getMessage()}
        {showCaret && (
          <div
            className={cn(
              "inline ml-2 text-xs text-nb-gray-300 -top-[1px] relative",
              "group-hover/accordion:text-nb-gray-200 transition-all",
            )}
          >
            {expanded ? (
              <ChevronUpIcon size={18} className={"shrink-0 inline"} />
            ) : (
              <ChevronDownIcon size={18} className={"shrink-0 inline"} />
            )}
          </div>
        )}
      </div>
    </div>
  );
};

const Mark = ({ children }: { children: React.ReactNode }) => {
  return (
    <span className={"text-nb-gray-100 dark:text-white font-normal"}>
      {children}
    </span>
  );
};

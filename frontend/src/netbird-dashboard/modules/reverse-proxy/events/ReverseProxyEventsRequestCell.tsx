// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import CopyToClipboardText from "@nb/components/CopyToClipboardText";
import TruncatedText from "@nb/components/ui/TruncatedText";
import { isL4Event } from "@/components/proxy/ProxyLogCells";
import type { ProxyAccessLog } from "@/lib/types";

type Props = {
  event: ProxyAccessLog;
  listenPort?: number;
};

export const ReverseProxyEventsMethodCell = ({ event }: Props) => {
  const className =
    "font-mono text-[0.82rem] font-medium text-nb-gray-300 min-w-[56px] inline-flex justify-center";

  if (isL4Event(event)) {
    return (
      <span className={`${className} text-nb-gray-200 uppercase`}>
        {event.protocol}
      </span>
    );
  }

  return <span className={className}>{event.method || "-"}</span>;
};

export const ReverseProxyEventsUrlCell = ({ event, listenPort }: Props) => {
  const isL4 = isL4Event(event);
  const host = event.host || "";
  const hostWithPort = isL4 && listenPort ? `${host}:${listenPort}` : host || "-";
  const fullUrl = isL4 ? hostWithPort : `${host}${event.path || ""}`;

  return (
    <TruncatedText
      text={fullUrl}
      maxWidth="360px"
      className={"text-nb-gray-300"}
      side={"top"}
      sideOffset={10}
      tooltipContent={
        <div className="max-w-sm break-all whitespace-normal text-xs text-nb-gray-300 dark:text-neutral-300">
          {fullUrl}
        </div>
      }
    >
      <CopyToClipboardText message={"URL has been copied to your clipboard"}>
        <span className="font-mono text-[0.82rem] whitespace-nowrap">
          <span className="text-nb-gray-200">{host || "-"}</span>
          {isL4 && listenPort && (
            <span className="text-nb-gray-300">:{listenPort}</span>
          )}
          {!isL4 && <span className="text-nb-gray-300">{event.path}</span>}
        </span>
      </CopyToClipboardText>
    </TruncatedText>
  );
};

// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import Code from "@nb/components/Code";
import { Code2 } from "lucide-react";
import { crowdsecInfo } from "@/components/proxy/ProxyLogCells";
import type { ProxyAccessLog } from "@/lib/types";
import { authMethodLabel } from "@nb/modules/reverse-proxy/events/ReverseProxyEventsAuthMethodCell";

type Props = {
  event: ProxyAccessLog;
  onViewRaw: (event: ProxyAccessLog) => void;
};

type Group = {
  label: string;
  entries: [string, string][];
};

const NAMESPACE_KEY_PATTERN = /^plg\.([a-z0-9_-]+)\./;

function groupMetadata(entries: [string, string][]): Group[] {
  const grouped = new Map<string, [string, string][]>();
  for (const entry of entries) {
    const match = NAMESPACE_KEY_PATTERN.exec(entry[0]);
    const label = match ? match[1] : "other";
    const arr = grouped.get(label) ?? [];
    arr.push(entry);
    grouped.set(label, arr);
  }
  return Array.from(grouped.entries())
    .sort(([a], [b]) => {
      if (a === "other") return 1;
      if (b === "other") return -1;
      return a.localeCompare(b);
    })
    .map(([label, items]) => ({
      label,
      entries: items.sort(([a], [b]) => a.localeCompare(b)),
    }));
}

function GroupBlock({ group }: { group: Group }) {
  const json = JSON.stringify(Object.fromEntries(group.entries), null, 2);
  const heading = group.label === "other" ? "Metadata" : group.label;

  return (
    <div className={"space-y-1.5"}>
      <div
        className={
          "text-[11px] font-medium uppercase tracking-wide text-nb-gray-400"
        }
      >
        {heading}
      </div>
      <Code dark small codeToCopy={json}>
        <Code.Line>{json}</Code.Line>
      </Code>
    </div>
  );
}

export default function ReverseProxyEventExpandedRow({
  event,
  onViewRaw,
}: Props) {
  const entries = Object.entries(event.metadata ?? {});
  const crowdsec = crowdsecInfo(event);
  const auth = authMethodLabel(event.auth_method_used);

  return (
    <div
      className={
        "px-4 py-4 space-y-3 border-t border-nb-gray-900 bg-nb-gray-940/30"
      }
      data-log-expanded
    >
      <div
        className={
          "flex flex-wrap items-center gap-x-6 gap-y-1 text-[0.8rem] text-nb-gray-400"
        }
      >
        {event.serviceName && (
          <span>
            Service:{" "}
            <span className={"text-nb-gray-200"}>{event.serviceName}</span>
          </span>
        )}
        {event.reason && (
          <span className={"text-red-500"}>Reason: {event.reason}</span>
        )}
        {auth && (
          <span>
            Auth: <span className={"text-nb-gray-200"}>{auth}</span>
          </span>
        )}
        {crowdsec && (
          <span>
            CrowdSec:{" "}
            <span className={"text-nb-gray-200"}>
              {crowdsec.label.replace("CrowdSec ", "")}
              {crowdsec.observe
                ? " (observe mode - logged, not blocked)"
                : " (blocked)"}
            </span>
          </span>
        )}
        <Button
          variant={"secondary"}
          size={"xs"}
          className={"ml-auto"}
          onClick={(e) => {
            e.stopPropagation();
            onViewRaw(event);
          }}
          data-testid={"view-raw"}
        >
          <Code2 size={13} />
          View Raw
        </Button>
      </div>
      {entries.length === 0 ? (
        <div className={"text-sm text-nb-gray-400 italic"}>
          No metadata recorded for this request.
        </div>
      ) : (
        groupMetadata(entries).map((g) => <GroupBlock key={g.label} group={g} />)
      )}
    </div>
  );
}

// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import FullTooltip from "@nb/components/FullTooltip";
import Badge from "@nb/components/Badge";
import EmptyRow from "@nb/modules/common-table-rows/EmptyRow";
import { CrowdSecBadge, crowdsecInfo, isL4Event } from "@/components/proxy/ProxyLogCells";
import type { ProxyAccessLog } from "@/lib/types";

type Props = {
  event: ProxyAccessLog;
};

export const ReverseProxyEventsStatusCell = ({ event }: Props) => {
  if (isL4Event(event))
    return crowdsecInfo(event) ? <CrowdSecBadge event={event} /> : <EmptyRow />;
  const code = Number(event.status_code) || 0;
  const isSuccess = code >= 200 && code < 400;
  const reason = event.reason?.trim();

  const badge = (
    <Badge variant={isSuccess ? "green" : "red"} className={"w-[50px]"}>
      {code || "-"}
    </Badge>
  );

  return (
    <div className={"flex items-center gap-2"}>
      {reason ? (
        <FullTooltip
          interactive={false}
          content={
            <div className={"max-w-xs text-xs break-words whitespace-normal"}>
              <span className={"text-nb-gray-400"}>Reason: </span>
              <span className={"text-nb-gray-100"}>{reason}</span>
            </div>
          }
        >
          <div className={"cursor-help w-fit"}>{badge}</div>
        </FullTooltip>
      ) : (
        badge
      )}
      <CrowdSecBadge event={event} />
    </div>
  );
};

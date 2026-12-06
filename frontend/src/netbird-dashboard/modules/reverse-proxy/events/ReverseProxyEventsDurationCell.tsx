// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import { formatDuration } from "@nb/utils/helpers";
import type { ProxyAccessLog } from "@/lib/types";

type Props = {
  event: ProxyAccessLog;
};

export const ReverseProxyEventsDurationCell = ({ event }: Props) => {
  return (
    <span className="text-nb-gray-300 text-[0.82rem] px-3 py-2 font-mono">
      {formatDuration(Number(event.duration_ms) || 0)}
    </span>
  );
};

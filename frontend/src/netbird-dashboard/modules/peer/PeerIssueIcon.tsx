// Modified by netbird-control on 2026-12-01. See NOTICE.md.
import FullTooltip from "@nb/components/FullTooltip";
import { cn } from "@nb/utils/helpers";
import { AlertTriangle, Clock } from "lucide-react";
import * as React from "react";
import { complianceInfo } from "@/components/peers/Compliance";
import { formatMaybeDate } from "@/lib/logfmt";
import type { Peer } from "@/lib/types";

// Returns a ready-to-render issue icon for the peer, or null when the
// peer is healthy. We expose this as a hook (rather than a component
// that may return null) so callers can react to "has issue" before
// committing to a layout slot.
//
// The icon and colour encode severity; the tooltip carries the specific
// message.
//   yellow clock    → login expired (routine, the user re-authenticates)
//   yellow triangle → bypassed (admin override, watch it)
//   red triangle    → non-compliant or approval required (admin action)
//
// Priority: bypassed → non-compliant → approval_required → login_expired.
// Admin action wins over the routine re-authentication.
export const usePeerIssueIcon = (peer: Peer): React.ReactNode | null => {
  const info = complianceInfo(peer);
  if (!info) return null;

  const ICON_SIZE = 18;
  const isBypassed = !!peer.force_approved;
  const loginOnly = !isBypassed && !peer.approval_required;

  const icon = loginOnly ? (
    <Clock size={ICON_SIZE} className={"shrink-0 text-yellow-400 cursor-help"} />
  ) : (
    <AlertTriangle
      size={ICON_SIZE}
      className={cn(
        "shrink-0 cursor-help",
        isBypassed ? "text-yellow-400" : "text-red-500",
      )}
    />
  );

  return (
    <FullTooltip
      contentClassName={"p-0 border-0"}
      content={
        <div className={"max-w-xs text-xs"}>
          <div
            className={cn(
              "px-4 py-2.5 border border-nb-gray-920",
              info.reason && "border-b-0",
            )}
          >
            {info.message}
            {info.expiresAt && (
              <div className={"mt-1.5 text-yellow-400"}>
                {info.tempDevice
                  ? "Temporary device - deleted automatically on "
                  : "Bypass expires: "}
                {formatMaybeDate(info.expiresAt)}
              </div>
            )}
          </div>
          {info.reason && (
            <div
              className={
                "px-4 py-2.5 border border-nb-gray-920 bg-nb-gray-930 rounded-b-md"
              }
            >
              <span className={"text-nb-gray-400"}>Reason: </span>
              <span className={"font-mono font-medium text-nb-gray-100"}>
                {info.reason}
              </span>
            </div>
          )}
        </div>
      }
    >
      {icon}
    </FullTooltip>
  );
};

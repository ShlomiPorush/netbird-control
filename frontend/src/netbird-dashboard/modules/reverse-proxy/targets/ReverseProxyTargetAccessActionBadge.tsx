// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Badge from "@nb/components/Badge";
import FullTooltip from "@nb/components/FullTooltip";
import { LockOpen, ShieldX } from "lucide-react";
import type { ReverseProxyTargetDetail } from "@nb/modules/reverse-proxy/targets/ReverseProxyTargetContext";

type Props = {
  action?: ReverseProxyTargetDetail["accessAction"];
};

export default function ReverseProxyTargetAccessActionBadge({
  action,
}: Readonly<Props>) {
  if (action !== "bypass" && action !== "block") return null;

  const blocked = action === "block";
  const label = blocked ? "Block Access" : "Bypass Authentication";
  const Icon = blocked ? ShieldX : LockOpen;

  return (
    <FullTooltip
      interactive={false}
      alignOffset={0}
      content={<span className={"text-xs"}>{label}</span>}
    >
      <Badge
        variant={"gray"}
        size={"xs"}
        className={"h-6 w-6 shrink-0 p-0"}
        role={"img"}
        aria-label={label}
        tabIndex={0}
        data-testid={"target-access-action-badge"}
      >
        <Icon
          size={12}
          className={blocked ? "text-red-500" : "text-yellow-400"}
          aria-hidden={true}
        />
      </Badge>
    </FullTooltip>
  );
}

// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Badge, { BadgeVariants } from "@nb/components/Badge";
import { cn, singularize } from "@nb/utils/helpers";
import { Layers3Icon, MonitorSmartphoneIcon } from "lucide-react";
import * as React from "react";
import { Link } from "react-router-dom";
import { Group } from "@nb/interfaces/Group";

type Props = {
  group?: Group;
  disableRedirect?: boolean;
  tab?: "peers" | "resources";
} & React.HTMLAttributes<HTMLDivElement> &
  BadgeVariants;

export default function PeerCountBadge({
  group,
  variant = "gray",
  className,
  disableRedirect = false,
  tab = "peers",
}: Props) {
  const isResources = tab === "resources";
  const count = (isResources ? group?.resources_count : group?.peers_count) ?? 0;

  const canRedirect = !!group?.id && !disableRedirect;

  const badge = (
    <Badge
      variant={variant}
      className={cn(
        className,
        "px-3 gap-2 whitespace-nowrap",
        canRedirect && "cursor-pointer",
      )}
      useHover={canRedirect}
    >
      {isResources ? <Layers3Icon size={12} /> : <MonitorSmartphoneIcon size={12} />}
      {singularize(isResources ? "Resources" : "Peers", count, true)}
    </Badge>
  );

  if (!canRedirect || !group?.id) return badge;
  return (
    <Link
      to={`/groups/${encodeURIComponent(group.id)}?tab=${tab}`}
      onClick={(e) => e.stopPropagation()}
      className={"inline-flex shrink-0"}
    >
      {badge}
    </Link>
  );
}

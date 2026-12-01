// Modified by netbird-control on 2026-12-01. See NOTICE.md.
import Badge, { BadgeVariants } from "@nb/components/Badge";
import { cn, singularize } from "@nb/utils/helpers";
import { MonitorSmartphoneIcon } from "lucide-react";
import * as React from "react";
import { Link } from "react-router-dom";
import { Group } from "@nb/interfaces/Group";

type Props = {
  group?: Group;
  disableRedirect?: boolean;
} & React.HTMLAttributes<HTMLDivElement> &
  BadgeVariants;

export default function PeerCountBadge({
  group,
  variant = "gray",
  className,
  disableRedirect = false,
}: Props) {
  const peerCount = group?.peers_count ?? 0;

  const canRedirect = !!group?.id && group?.name !== "All" && !disableRedirect;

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
      <MonitorSmartphoneIcon size={12} />
      {singularize("Peers", peerCount, true)}
    </Badge>
  );

  if (!canRedirect || !group?.id) return badge;
  return (
    <Link
      to={`/groups/${encodeURIComponent(group.id)}?tab=peers`}
      onClick={(e) => e.stopPropagation()}
      className={"inline-flex shrink-0"}
    >
      {badge}
    </Link>
  );
}

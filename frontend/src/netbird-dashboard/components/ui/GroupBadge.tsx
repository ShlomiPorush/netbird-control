// Modified by netbird-control on 2026-12-01. See NOTICE.md.
import Badge from "@nb/components/Badge";
import { GroupBadgeIcon } from "@nb/components/ui/GroupBadgeIcon";
import { SmallBadge } from "@nb/components/ui/SmallBadge";
import TruncatedText from "@nb/components/ui/TruncatedText";
import { cn } from "@nb/utils/helpers";
import { XIcon } from "lucide-react";
import * as React from "react";
import { Group } from "@nb/interfaces/Group";
import { Link } from "react-router-dom";

type Props = {
  group: Group;
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
  showX?: boolean;
  children?: React.ReactNode;
  className?: string;
  showNewBadge?: boolean;
  maxChars?: number;
  maxWidth?: string;
  hideTooltip?: boolean;
  textClassName?: string;
  redirectGroupTab?: string;
  redirectToGroupPage?: boolean;
};

export default function GroupBadge({
  onClick,
  group,
  showX = false,
  children,
  className,
  showNewBadge = false,
  maxChars = 20,
  maxWidth,
  hideTooltip = false,
  textClassName,
  redirectGroupTab,
  redirectToGroupPage = false,
}: Readonly<Props>) {
  const isNew = !group?.id;
  const groupPage =
    redirectToGroupPage && group?.id
      ? `/groups/${encodeURIComponent(group.id)}${
          redirectGroupTab
            ? `?tab=${encodeURIComponent(redirectGroupTab)}`
            : ""
        }`
      : undefined;

  const badge = (
    <Badge
      key={group.id ?? group.name}
      useHover={!!onClick || redirectToGroupPage}
      data-testid={"group-badge"}
      variant={"gray-ghost"}
      className={cn("transition-all group whitespace-nowrap", className)}
      onClick={
        onClick
          ? (e) => {
              e.preventDefault();
              onClick(e);
            }
          : undefined
      }
    >
      <GroupBadgeIcon id={group?.id} issued={group?.issued} />
      <TruncatedText
        text={group?.name || ""}
        maxChars={maxChars}
        maxWidth={maxWidth}
        className={textClassName}
        hideTooltip={hideTooltip}
      />
      {children}
      {isNew && showNewBadge && <SmallBadge />}
      {showX && (
        <XIcon
          size={12}
          className={
            "cursor-pointer group-hover:text-nb-gray-100 transition-all shrink-0"
          }
        />
      )}
    </Badge>
  );

  if (!groupPage) return badge;
  return (
    <Link to={groupPage} className={"inline-flex max-w-full min-w-0"}>
      {badge}
    </Link>
  );
}

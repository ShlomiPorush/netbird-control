// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Badge from "@nb/components/Badge";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@nb/components/HoverCard";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@nb/components/Popover";
import { ScrollArea } from "@nb/components/ScrollArea";
import GroupBadge from "@nb/components/ui/GroupBadge";
import PeerCountBadge from "@nb/components/ui/PeerCountBadge";
import { cn } from "@nb/utils/helpers";
import { ArrowRightIcon, PencilLineIcon } from "lucide-react";
import { useTapInsteadOfHover } from "@/lib/useTapInsteadOfHover";
import { Group } from "@nb/interfaces/Group";
import EmptyRow from "@nb/modules/common-table-rows/EmptyRow";

type Props = {
  groups: Group[];
  label?: string;
  onClick?: () => void;
  className?: string;
  redirectGroupTab?: string;
  disableRedirect?: boolean;
  // countOnly collapses the visible chip to a single "N Groups" badge
  // when there are 2+ groups. The first-group + "+N" pattern is
  // suppressed in favour of a count summary; the hover card still
  // shows the full list.
  countOnly?: boolean;
  // countThreshold raises the size at which countOnly kicks in.
  // Default 1 means "collapse when length > 1". A threshold of 2
  // shows up to 2 groups inline and only collapses when there are 3+.
  countThreshold?: number;
  linkSingleGroup?: boolean;
};

export default function MultipleGroups({
  groups,
  label = "Assigned Groups",
  onClick,
  className,
  redirectGroupTab,
  disableRedirect = false,
  countOnly = false,
  countThreshold = 1,
  linkSingleGroup = false,
}: Readonly<Props>) {
  const tap = useTapInsteadOfHover();
  const hoverClassName = disableRedirect
    ? ""
    : "group-hover:bg-gray-100 dark:group-hover:bg-nb-gray-800";

  if (!groups || groups?.length === 0) return <EmptyRow />;
  const orderedGroups = [...groups].sort((a, b) => {
    if (a.name === "All") return 1;
    if (b.name === "All") return -1;
    const aPeerCount = a.peers_count ?? 0;
    const bPeerCount = b.peers_count ?? 0;
    if (aPeerCount !== bPeerCount) return bPeerCount - aPeerCount;
    return a.name.localeCompare(b.name);
  });
  const firstGroup = orderedGroups.length > 0 ? orderedGroups[0] : undefined;
  const otherGroups = orderedGroups.length > 0 ? orderedGroups.slice(1) : [];

  if (linkSingleGroup && !disableRedirect && firstGroup?.id && !otherGroups.length) {
    return (
      <div className={"flex"} onClick={(e) => e.stopPropagation()}>
        <GroupBadge
          group={firstGroup}
          showNewBadge={true}
          redirectToGroupPage={true}
          redirectGroupTab={redirectGroupTab}
        />
      </div>
    );
  }

  const trigger = (
    <div
      className={cn("inline-flex items-center gap-2 z-0", className)}
      data-testid={"multiple-groups"}
      onClick={onClick}
    >
      {countOnly && orderedGroups.length > countThreshold ? (
        <Badge
          variant={"gray-ghost"}
          useHover={true}
          className={cn("px-3 gap-2 whitespace-nowrap", hoverClassName)}
        >
          {orderedGroups.length} Groups
        </Badge>
      ) : countOnly ? (
        <div className={"inline-flex items-center gap-2"}>
          {orderedGroups.map((group) => (
            <GroupBadge
              key={group?.id || group?.name}
              group={group}
              showNewBadge={true}
              className={hoverClassName}
            />
          ))}
        </div>
      ) : (
        <>
          {firstGroup && (
            <GroupBadge
              group={firstGroup}
              showNewBadge={true}
              className={hoverClassName}
            />
          )}
          {otherGroups && otherGroups.length > 0 && (
            <Badge
              variant={"gray-ghost"}
              useHover={true}
              className={cn("px-3 gap-2 whitespace-nowrap", hoverClassName)}
            >
              + {otherGroups.length}
            </Badge>
          )}
        </>
      )}
    </div>
  );

  const list = (
    <>
      <div className={"text-sm font-medium text-left px-5 pt-3"}>{label}</div>
      <ScrollArea
        className={"max-h-[285px] overflow-y-auto flex flex-col px-5 pt-3"}
      >
        <div className={"flex flex-col gap-2 items-start mb-2 last:pb-2"}>
          {orderedGroups.map((group) => {
            return (
              group && (
                <div
                  key={group?.id || group?.name}
                  className={"flex gap-2 items-center justify-between w-full"}
                >
                  <GroupBadge
                    group={group}
                    className={"py-0"}
                    textClassName={"py-1.5"}
                    showNewBadge={true}
                    redirectToGroupPage={!disableRedirect}
                    redirectGroupTab={redirectGroupTab}
                  ></GroupBadge>
                  <ArrowRightIcon size={14} />
                  <PeerCountBadge
                    group={group}
                    disableRedirect={disableRedirect}
                    tab={redirectGroupTab === "resources" ? "resources" : "peers"}
                  />
                </div>
              )
            );
          })}
        </div>
      </ScrollArea>
    </>
  );

  if (tap) {
    return (
      <div className={"flex"}>
        <Popover>
          <PopoverTrigger asChild>
            <button type={"button"} onClick={(e) => e.stopPropagation()}>
              {trigger}
            </button>
          </PopoverTrigger>
          <PopoverContent
            className={"p-0 w-auto max-w-[90vw]"}
            onClick={(e) => e.stopPropagation()}
          >
            {list}
          </PopoverContent>
        </Popover>
      </div>
    );
  }

  return (
    <div className={"flex"}>
      <HoverCard openDelay={200} closeDelay={100}>
        <HoverCardTrigger>{trigger}</HoverCardTrigger>
        <HoverCardContent
          className={"p-0"}
          onClick={(e) => e.stopPropagation()}
        >
          {list}
        </HoverCardContent>
      </HoverCard>
    </div>
  );
}

export const TransparentEditIconButton = () => {
  return (
    <div
      className={
        "h-[34px] w-[34px] !p-0 opacity-0 group-hover:opacity-100 flex items-center justify-center text-nb-gray-400 hover:text-nb-gray-100"
      }
    >
      <PencilLineIcon size={16} />
    </div>
  );
};

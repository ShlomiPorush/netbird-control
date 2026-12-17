// Modified by netbird-control on 2026-12-01. See NOTICE.md.
import { cn } from "@nb/utils/helpers";
import { TagIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { Peer } from "@/lib/types";
import ActiveInactiveRow from "@nb/modules/common-table-rows/ActiveInactiveRow";
import { usePeerIssueIcon } from "@nb/modules/peer/PeerIssueIcon";

type Props = {
  peer: Peer;
  linkToPeer?: boolean;
  fluid?: boolean;
};
export default function PeerNameCell({
  peer,
  linkToPeer = true,
  fluid = false,
}: Props) {
  const navigate = useNavigate();
  const issueIcon = usePeerIssueIcon(peer);

  const owner = peer.owner_email || peer.owner_name;
  const blockedReason =
    peer.approval_required && !peer.force_approved
      ? peer.disapproval_reason
      : undefined;

  return (
    <div>
      <div
        className={cn(
          "flex items-center gap-2 text-nb-gray-300 dark:text-neutral-300 transition-all py-2 px-3 rounded-md ",
          fluid ? "w-fit max-w-full min-w-0" : "max-w-[280px]",
          linkToPeer &&
            "hover:text-nb-gray-100 dark:hover:text-neutral-100 cursor-pointer",
          linkToPeer &&
            (fluid
              ? "before:absolute before:inset-0 before:-z-[1] before:rounded-md before:transition-all group-hover/name-cell:before:bg-nb-gray-900/60 group-hover/name-cell:text-nb-gray-100 dark:group-hover/name-cell:text-neutral-100"
              : "hover:bg-nb-gray-900/60"),
        )}
        data-testid="peer-name-cell"
        aria-label={`View details of peer ${peer.name}`}
        onClick={(e) => {
          if (!linkToPeer) return;
          e.preventDefault();
          e.stopPropagation();
          navigate(`/peers/${encodeURIComponent(peer.id)}`);
        }}
      >
        <ActiveInactiveRow
          active={!!peer.connected}
          text={peer.name || "-"}
          fluid={fluid}
        >
          {owner && (
            <div className={"text-nb-gray-400 font-light truncate"}>
              {owner}
            </div>
          )}
          <PeerTags tags={peer.tags} note={peer.note} />
          {blockedReason && (
            <div
              className={"text-xs text-red-500 truncate"}
              title={blockedReason}
            >
              Blocked: {blockedReason}
            </div>
          )}
        </ActiveInactiveRow>
        {(!fluid || issueIcon) && (
          <div
            className={
              "ml-auto shrink-0 w-6 h-6 flex items-center justify-center"
            }
          >
            {issueIcon}
          </div>
        )}
      </div>
    </div>
  );
}

export function PeerTags({ tags, note }: { tags?: string[]; note?: string }) {
  if (!tags?.length) return null;
  const shown = tags.slice(0, 3);
  return (
    <div
      className={"mt-1 flex items-center gap-1 flex-wrap"}
      title={note || undefined}
    >
      {shown.map((tag) => (
        <span
          key={tag}
          className={
            "inline-flex items-center gap-1 rounded border border-nb-gray-900 bg-white dark:bg-nb-gray-930/60 px-1.5 py-px text-[0.68rem] font-normal text-nb-gray-300"
          }
        >
          <TagIcon size={9} className={"shrink-0"} />
          {tag}
        </span>
      ))}
      {tags.length > shown.length && (
        <span className={"text-[0.68rem] text-nb-gray-400"}>
          +{tags.length - shown.length}
        </span>
      )}
    </div>
  );
}

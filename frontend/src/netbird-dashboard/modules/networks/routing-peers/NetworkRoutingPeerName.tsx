// Modified by netbird-control on 2026-12-17. See NOTICE.md.
import GroupBadge from "@nb/components/ui/GroupBadge";
import PeerCountBadge from "@nb/components/ui/PeerCountBadge";
import TextWithTooltip from "@nb/components/ui/TextWithTooltip";
import { cn } from "@nb/utils/helpers";
import { ArrowRightIcon } from "lucide-react";
import type { Group } from "@nb/interfaces/Group";
import PeerNameCell from "@nb/modules/peers/PeerNameCell";
import type { NbGroup, Peer, Router } from "@/lib/types";

export type RouterLookups = {
  peers: Map<string, Peer>;
  groups: Map<string, NbGroup>;
  canOpenPeer: boolean;
  canOpenGroup: boolean;
};

export const routerGroupRefs = (router: Router) =>
  router.peerGroupRefs?.length
    ? router.peerGroupRefs
    : (router.peerGroups || []).map((name) => ({ id: "", name }));

export const routerTarget = (router: Router) =>
  router.peer ||
  routerGroupRefs(router)
    .map((g) => g.name)
    .join(", ") ||
  "-";

type Props = {
  router: Router;
  lookups: RouterLookups;
  fluid?: boolean;
};
export const NetworkRoutingPeerName = ({
  router,
  lookups,
  fluid = false,
}: Props) => {
  const peer = router.peerId ? lookups.peers.get(router.peerId) : undefined;

  if (peer) {
    return (
      <PeerNameCell
        peer={peer}
        linkToPeer={lookups.canOpenPeer}
        fluid={fluid}
      />
    );
  }

  if (router.peer) {
    return (
      <div
        className={cn(
          "flex py-2 px-3 text-sm text-nb-gray-300 dark:text-neutral-300",
          fluid && "min-w-0 max-w-full",
        )}
      >
        <TextWithTooltip text={router.peer} fluid={fluid} />
      </div>
    );
  }

  const refs = routerGroupRefs(router);
  if (!refs.length) return <div className={"px-3 text-nb-gray-400"}>-</div>;

  return (
    <div className={"flex flex-col gap-1.5 px-3"}>
      {refs.map((ref) => {
        const known = ref.id ? lookups.groups.get(ref.id) : undefined;
        const group: Group = {
          id: ref.id || undefined,
          name: ref.name,
          peers_count: known?.peers_count,
        };
        return (
          <div
            key={ref.id || ref.name}
            className={cn(
              "flex items-center gap-2 min-w-0",
              !fluid && "max-w-[295px]",
            )}
          >
            <GroupBadge
              group={group}
              redirectToGroupPage={lookups.canOpenGroup}
              redirectGroupTab={"peers"}
              className={cn(fluid && "min-w-0")}
            />
            {known && (
              <>
                <ArrowRightIcon size={14} className={"shrink-0"} />
                <PeerCountBadge
                  group={group}
                  disableRedirect={!lookups.canOpenGroup}
                  className={"shrink-0"}
                />
              </>
            )}
          </div>
        );
      })}
    </div>
  );
};

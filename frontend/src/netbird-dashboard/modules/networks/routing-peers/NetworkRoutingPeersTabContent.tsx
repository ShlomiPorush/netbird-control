// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import InlineLink from "@nb/components/InlineLink";
import Paragraph from "@nb/components/Paragraph";
import { ExternalLinkIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { routerGroupRefs } from "@nb/modules/networks/routing-peers/NetworkRoutingPeerName";
import NetworkRoutingPeerModal from "@nb/modules/networks/routing-peers/NetworkRoutingPeerModal";
import NetworkRoutingPeersTable, {
  RouterRowActions,
} from "@nb/modules/networks/routing-peers/NetworkRoutingPeersTable";
import { ListLoadError } from "@/components/networks/ListLoadError";
import { useNetworkRights } from "@/components/networks/networkRules";
import { useConfirm } from "@/contexts/ConfirmContext";
import { useDeleteRouter } from "@/lib/mutations";
import { useGroups, usePeers } from "@/lib/queries";
import type { Router } from "@/lib/types";

type Props = {
  networkId: string;
  networkName: string;
  routers: Router[];
  listed: boolean;
  canEdit: boolean;
  onRetry: () => void;
};

export const NetworkRoutingPeersTabContent = ({
  networkId,
  networkName,
  routers,
  listed,
  canEdit,
  onRetry,
}: Props) => {
  const { canManage, canOpenPeer, tenantAdmin } = useNetworkRights();
  const confirm = useConfirm();
  const { mutateAsync: removeRouter } = useDeleteRouter(networkId);
  const peers = usePeers().data;
  const groups = useGroups(canManage).data;
  const [adding, setAdding] = useState(false);

  const actions = useMemo<RouterRowActions>(
    () => ({
      lookups: {
        peers: new Map((peers || []).map((p) => [p.id, p])),
        groups: new Map((groups || []).map((g) => [g.id, g])),
        canOpenPeer,
        canOpenGroup: tenantAdmin,
      },
      onRemove: canEdit
        ? async (router) => {
            if (!router.id) return;
            const ok = await confirm({
              title: "Remove Routing Peer",
              message:
                "Remove this routing peer from the network? Traffic will no longer route through it.",
              confirmText: "Remove",
            });
            if (!ok) return;
            try {
              await removeRouter(router.id);
            } catch (e) {
              await confirm({
                title: "Remove Failed",
                message: (e as Error).message,
                confirmText: "OK",
                danger: false,
              });
            }
          }
        : undefined,
    }),
    [peers, groups, canOpenPeer, tenantAdmin, canEdit, confirm, removeRouter],
  );

  const rows = useMemo(
    () =>
      routers.map((router) => {
        const peer = router.peerId ? actions.lookups.peers.get(router.peerId) : undefined;
        return {
          ...router,
          search: [
            router.peer,
            peer?.ip,
            peer?.dns_label,
            ...routerGroupRefs(router).map((g) => g.name),
          ]
            .filter(Boolean)
            .join(" "),
        };
      }),
    [routers, actions],
  );

  return (
    <div className={"px-4 sm:px-8"} id={"routing-peers"}>
      <div className={"flex justify-between items-center mb-5"}>
        <div>
          <Paragraph>
            Add routing peers to this network to access resources inside this
            network.{" "}
            <InlineLink
              href={"https://docs.netbird.io/manage/networks#routing-peers"}
              target={"_blank"}
            >
              Learn more
              <ExternalLinkIcon size={12} />
            </InlineLink>
          </Paragraph>
        </div>
      </div>
      {listed ? (
        <NetworkRoutingPeersTable
          routers={rows}
          actions={actions}
          onAdd={canEdit ? () => setAdding(true) : undefined}
        />
      ) : (
        <ListLoadError what={"routing peers"} onRetry={onRetry} />
      )}
      <NetworkRoutingPeerModal
        networkId={networkId}
        networkName={networkName}
        open={adding}
        setOpen={setAdding}
      />
    </div>
  );
};

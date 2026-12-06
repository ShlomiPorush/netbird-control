// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import { usePortalElement } from "@nb/hooks/usePortalElement";
import MinimalPeersTable from "@nb/modules/peer/MinimalPeersTable";
import NoResults from "@nb/components/ui/NoResults";
import PeerIcon from "@nb/assets/icons/PeerIcon";
import Paragraph from "@nb/components/Paragraph";
import type { DetailPeer, Peer } from "@/lib/types";

type Props = {
  peers: DetailPeer[];
  onRefresh: () => void;
};

export const UserPeersSection = ({ peers, onRefresh }: Props) => {
  const { ref: headingRef, portalTarget } =
    usePortalElement<HTMLHeadingElement>();

  return (
    <div className={"pb-10 p-default"}>
      <div className={"max-w-6xl"}>
        <div className={"flex justify-between items-center mb-5"}>
          <div>
            <h2 ref={headingRef}>Peers</h2>
            <Paragraph>View all peers registered by this user.</Paragraph>
          </div>
        </div>

        <MinimalPeersTable
          isLoading={false}
          peers={peers as Peer[]}
          headingTarget={portalTarget}
          onRefresh={onRefresh}
          getStartedCard={
            <NoResults
              className={"py-4"}
              title={"This user has no registered peers"}
              description={
                "Install NetBird and sign in as this user to register peers."
              }
              icon={<PeerIcon size={20} className={"fill-nb-gray-300"} />}
            />
          }
        />
      </div>
    </div>
  );
};

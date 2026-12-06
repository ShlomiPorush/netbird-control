// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import { useNavigate } from "react-router-dom";
import { NetworkInformationSquare } from "@nb/modules/networks/misc/NetworkInformationSquare";
import {
  ConflictBadge,
  ManagedByApiBadge,
} from "@/components/networks/ManagedByApiBadge";
import { networkHref } from "@/components/networks/networkRules";
import type { Network } from "@/lib/types";

type Props = {
  network: Network;
  conflicts: number;
};
export default function NetworkNameCell({ network, conflicts }: Readonly<Props>) {
  const navigate = useNavigate();

  const isActive = (network.routingPeers ?? 0) > 0;

  return (
    <div className={"flex gap-3 items-center min-w-[225px] max-w-[520px]"}>
      <NetworkInformationSquare
        name={network.name || network.id}
        active={isActive}
        onClick={() => navigate(networkHref(network.id))}
        description={network.description}
      />
      {(network.managedByApi || conflicts > 0) && (
        <div className={"flex flex-col items-start gap-1.5 shrink-0"}>
          {network.managedByApi && <ManagedByApiBadge />}
          {conflicts > 0 && <ConflictBadge count={conflicts} />}
        </div>
      )}
    </div>
  );
}

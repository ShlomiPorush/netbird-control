// Modified by netbird-control on 2026-12-17. See NOTICE.md.
import { stopRowClick } from "@nb/components/table/DataTable";
import { cn } from "@nb/utils/helpers";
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
  fluid?: boolean;
};
export default function NetworkNameCell({
  network,
  conflicts,
  fluid = false,
}: Readonly<Props>) {
  const navigate = useNavigate();

  const isActive = (network.routingPeers ?? 0) > 0;

  return (
    <div
      className={cn(
        "flex gap-3 items-center min-w-0",
        fluid ? "w-fit max-w-full" : "min-w-[225px] max-w-[520px]",
      )}
      onClick={stopRowClick}
    >
      <NetworkInformationSquare
        name={network.name || network.id}
        active={isActive}
        onClick={() => navigate(networkHref(network.id))}
        description={network.description}
        fluid={fluid}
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

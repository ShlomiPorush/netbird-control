// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Badge from "@nb/components/Badge";
import Button from "@nb/components/Button";
import { cn } from "@nb/utils/helpers";
import { HelpCircle, PlusCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import EmptyRow from "@nb/modules/common-table-rows/EmptyRow";
import {
  networkHref,
  useNetworkRights,
} from "@/components/networks/networkRules";
import { TapTooltip } from "@/components/policies/TapTooltip";
import type { Network } from "@/lib/types";

type Props = {
  network: Network;
};

export function HighAvailabilityText({ active }: { active: boolean }) {
  return (
    <div className={"max-w-xs text-xs"}>
      {active ? (
        <>
          High availability is{" "}
          <span className={"text-green-500 font-medium"}>active</span> for this
          network.
          <div className={"inline-flex mt-2"}>
            You can add more routing peers to increase the availability of this
            network.
          </div>
        </>
      ) : (
        <>
          High availability is currently{" "}
          <span className={"text-yellow-400 font-medium"}>inactive</span> for
          this network.
          <div className={"inline-flex mt-2"}>
            Go ahead and add more routing peers or groups with routing peers to
            enable high availability for this network.
          </div>
        </>
      )}
    </div>
  );
}

export default function NetworkRoutingPeerCell({ network }: Props) {
  const navigate = useNavigate();
  const { canChange } = useNetworkRights();

  const count = network.routingPeers ?? 0;
  const isHighlyAvailable = count >= 2;
  const isActive = count > 0;
  const canAdd = !!network.canEdit && canChange(network);
  const openRouters = () => navigate(networkHref(network.id, "routers"));

  if (!isActive && !canAdd) return <EmptyRow />;

  return (
    <div
      className={"flex gap-3 items-center"}
      onClick={(e) => e.stopPropagation()}
    >
      {isActive && (
        <TapTooltip
          label={`${count} routing peer${count === 1 ? "" : "s"}`}
          content={<HighAvailabilityText active={isHighlyAvailable} />}
        >
          <Badge
            variant={isHighlyAvailable ? "green" : "gray"}
            className={cn(
              "inline-flex gap-2 min-w-[110px] font-medium items-center justify-center min-h-[34px] cursor-pointer",
            )}
            onClick={openRouters}
            useHover={true}
          >
            <div
              className={cn(
                "h-2 w-2 rounded-full",
                isHighlyAvailable ? "bg-green-500" : "bg-yellow-400",
              )}
            ></div>
            {count} {count === 1 ? "Peer" : "Peers"}
            <HelpCircle size={12} />
          </Badge>
        </TapTooltip>
      )}
      {canAdd && (
        <Button
          size={"xs"}
          variant={"secondary"}
          className={"!px-3"}
          onClick={openRouters}
          aria-label={"Add routing peer"}
        >
          <PlusCircle size={12} />
          Add
        </Button>
      )}
    </div>
  );
}

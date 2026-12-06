// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Badge from "@nb/components/Badge";
import { ShieldIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";
import EmptyRow from "@nb/modules/common-table-rows/EmptyRow";
import { networkHref } from "@/components/networks/networkRules";
import type { Network } from "@/lib/types";

type Props = {
  network: Network;
};

export const NetworkPolicyCell = ({ network }: Props) => {
  const navigate = useNavigate();

  const count = network.policies || 0;

  if (!count) return <EmptyRow />;

  return (
    <Badge
      variant={"gray"}
      useHover={true}
      className={"cursor-pointer w-fit"}
      onClick={(e) => {
        e.stopPropagation();
        navigate(networkHref(network.id, "policies"));
      }}
    >
      <ShieldIcon size={14} className={"text-green-500"} />
      <div>
        <span className={"font-medium text-xs"}>{count}</span>
      </div>
    </Badge>
  );
};

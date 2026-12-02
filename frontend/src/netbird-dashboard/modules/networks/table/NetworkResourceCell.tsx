// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Badge from "@nb/components/Badge";
import Button from "@nb/components/Button";
import { LayersIcon, PlusCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import EmptyRow from "@nb/modules/common-table-rows/EmptyRow";
import { networkHref } from "@/components/networks/networkRules";
import type { Network } from "@/lib/types";

type Props = {
  network: Network;
};

export const NetworkResourceCell = ({ network }: Props) => {
  const navigate = useNavigate();

  const count = network.resources || 0;
  const canAdd = !!network.canEdit && !network.managedByApi;

  if (!count && !canAdd) return <EmptyRow />;

  return (
    <div className={"flex gap-3"}>
      {count > 0 && (
        <Badge
          variant={"gray"}
          useHover={true}
          className={"cursor-pointer"}
          onClick={(e) => {
            e.stopPropagation();
            navigate(networkHref(network.id));
          }}
        >
          <LayersIcon size={14} />
          <div>
            <span className={"font-medium text-xs"}>{count}</span>
          </div>
        </Badge>
      )}
      {canAdd && (
        <Button
          size={"xs"}
          variant={"secondary"}
          className={"!px-3"}
          onClick={(e) => {
            e.stopPropagation();
            navigate(networkHref(network.id, "resources"));
          }}
          data-testid={"add-resource"}
        >
          <PlusCircle size={12} />
          Add
        </Button>
      )}
    </div>
  );
};

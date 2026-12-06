// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Badge from "@nb/components/Badge";
import { Server } from "lucide-react";

type Props = {
  count: number;
};

export default function ClustersConnectedCell({ count }: Readonly<Props>) {
  return (
    <div className={"flex"}>
      <Badge variant={"gray"}>
        <Server size={11} />
        <div>
          <span className={"font-medium text-xs"}>{count}</span>
        </div>
      </Badge>
    </div>
  );
}

// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import FullTooltip from "@nb/components/FullTooltip";
import { ServerIcon, UserCog } from "lucide-react";
import type { ProxyCluster } from "@/lib/types";

type Props = {
  cluster: ProxyCluster;
};

export const clusterTypeLabel = (cluster: ProxyCluster) =>
  cluster.type === "shared" ? "Shared" : "Dedicated";

export const ClusterTypeIndicator = ({ cluster }: Props) => {
  if (cluster.type !== "shared") {
    return (
      <FullTooltip
        content={
          <div className={"text-xs max-w-xs"}>
            <span className={"font-medium text-nb-gray-100 dark:text-white"}>
              Dedicated cluster.
            </span>{" "}
            Runs for this account only, on infrastructure you or NetBird
            operate for you.
          </div>
        }
      >
        <UserCog size={12} className={"shrink-0 text-netbird"} />
      </FullTooltip>
    );
  }
  return (
    <FullTooltip
      content={
        <div className={"text-xs max-w-xs"}>
          <span className={"font-medium text-nb-gray-100 dark:text-white"}>
            Shared cluster.
          </span>{" "}
          Run by NetBird and available to every account.
        </div>
      }
    >
      <ServerIcon size={12} className={"shrink-0 text-nb-gray-300"} />
    </FullTooltip>
  );
};

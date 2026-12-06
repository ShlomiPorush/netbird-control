// Modified by netbird-control on 2026-12-02. See NOTICE.md.
"use client";

import Badge from "@nb/components/Badge";
import { cn } from "@nb/utils/helpers";
import { AlertTriangle, Globe, Server } from "lucide-react";
import FullTooltip from "@nb/components/FullTooltip";
import InlineLink from "@nb/components/InlineLink";
import type { ProxyCluster, ProxyService } from "@/lib/types";

type Props = {
  reverseProxy: ProxyService;
  clusters: ProxyCluster[];
  compact?: boolean;
};

export default function ReverseProxyClusterCell({
  reverseProxy,
  clusters,
  compact,
}: Readonly<Props>) {
  const clusterAddress = reverseProxy.cluster;
  const cluster = clusters.find(
    (c) => c.address === clusterAddress || c.id === clusterAddress,
  );
  const isOffline = !!cluster && !cluster.online;

  if (!clusterAddress) {
    return compact ? (
      <FullTooltip
        interactive={false}
        content={
          <span className={"text-xs"}>
            <span className={"text-nb-gray-400"}>Cluster: </span>
            <span className={"text-nb-gray-100"}>All</span>
          </span>
        }
      >
        <span
          className={"inline-flex items-center gap-1.5 truncate cursor-help"}
        >
          <Globe size={11} className={"shrink-0"} />
          All
        </span>
      </FullTooltip>
    ) : (
      <div className="flex items-center gap-2" data-cluster-cell>
        <Badge variant="gray" className="font-normal">
          <Globe size={12} />
          All
        </Badge>
      </div>
    );
  }

  if (!isOffline) {
    return compact ? (
      <FullTooltip
        interactive={false}
        content={
          <span className={"text-xs"}>
            <span className={"text-nb-gray-400"}>Cluster: </span>
            <span className={"text-nb-gray-100"}>{clusterAddress}</span>
          </span>
        }
        className={"max-w-full"}
      >
        <span className={"flex items-center gap-1.5 min-w-0 cursor-help"}>
          <Server
            size={11}
            className={cn("shrink-0", cluster && "text-green-500")}
          />
          <span className={"truncate"}>{clusterAddress}</span>
        </span>
      </FullTooltip>
    ) : (
      <div className="flex items-center gap-2" data-cluster-cell>
        <Badge variant={"gray"} className={cn("font-normal")}>
          <Server size={11} className={cn(cluster && "text-green-500")} />
          {clusterAddress}
        </Badge>
      </div>
    );
  }

  return (
    <FullTooltip
      content={
        <div className={"text-xs max-w-xs"}>
          Cluster {clusterAddress} is offline. Please try again in a few
          minutes. If the issue persists, check{" "}
          <InlineLink href={"https://status.netbird.io/"} target={"_blank"}>
            NetBird Status
          </InlineLink>{" "}
          or reach out to{" "}
          <InlineLink href={"mailto:support@netbird.io"}>
            support@netbird.io
          </InlineLink>
        </div>
      }
      align={"center"}
      alignOffset={0}
      className={compact ? "max-w-full" : undefined}
    >
      {compact ? (
        <span
          className={
            "flex items-center gap-1.5 min-w-0 text-red-500 cursor-help"
          }
        >
          <AlertTriangle size={11} className={"shrink-0"} />
          <span className={"truncate"}>{clusterAddress}</span>
          <span className={"shrink-0"}>Offline</span>
        </span>
      ) : (
        <div className="flex items-center gap-2" data-cluster-cell>
          <Badge variant={"red"} className={cn("font-normal")}>
            <AlertTriangle size={11} />
            {clusterAddress}
          </Badge>
        </div>
      )}
    </FullTooltip>
  );
}

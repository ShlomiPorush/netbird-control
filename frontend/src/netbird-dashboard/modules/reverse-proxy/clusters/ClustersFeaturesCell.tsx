// Modified by netbird-control on 2026-12-05. See NOTICE.md.
import Badge from "@nb/components/Badge";
import FullTooltip from "@nb/components/FullTooltip";
import { Lock, ShieldAlert, SlidersHorizontal, Globe } from "lucide-react";
import EmptyRow from "@nb/modules/common-table-rows/EmptyRow";
import type { ProxyCluster } from "@/lib/types";

type Props = {
  cluster: ProxyCluster;
};

type Feature = {
  key: string;
  label: string;
  description: React.ReactNode;
  icon: React.ReactNode;
};

export function clusterFeatures(cluster: ProxyCluster): Feature[] {
  const features: Feature[] = [];
  if (cluster.supportsCustomPorts) {
    features.push({
      key: "custom-ports",
      label: "Custom Ports",
      description: "Cluster can bind arbitrary TCP/UDP ports for services.",
      icon: <SlidersHorizontal size={14} className={"text-netbird"} />,
    });
  }
  if (cluster.requireSubdomain) {
    features.push({
      key: "subdomain",
      label: "Subdomain Required",
      description:
        "Services on this cluster must use a subdomain. The bare cluster domain is not addressable.",
      icon: <Globe size={14} className={"text-nb-gray-300"} />,
    });
  }
  if (cluster.supportsCrowdsec) {
    features.push({
      key: "crowdsec",
      label: "CrowdSec",
      description:
        "Cluster has CrowdSec IP reputation configured across all active proxies.",
      icon: <ShieldAlert size={14} className={"text-green-500"} />,
    });
  }
  if (cluster.private) {
    features.push({
      key: "private",
      label: "Private",
      description: (
        <>
          Lets you publish services that are only reachable from peers in your
          NetBird network. Required for{" "}
          <span className={"font-medium text-nb-gray-100 dark:text-white"}>NetBird-Only Access</span>{" "}
          and{" "}
          <span className={"font-medium text-nb-gray-100 dark:text-white"}>Proxy Cluster</span>{" "}
          target types.
        </>
      ),
      icon: <Lock size={14} className={"text-netbird"} />,
    });
  }
  return features;
}

export default function ClustersFeaturesCell({ cluster }: Readonly<Props>) {
  const features = clusterFeatures(cluster);

  if (features.length === 0) {
    return <EmptyRow />;
  }

  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      {features.map((f) => (
        <FullTooltip
          key={f.key}
          content={
            <div className={"text-xs max-w-xs"}>
              <div className={"font-medium text-nb-gray-100 dark:text-white"}>{f.label}</div>
              <div className={"text-nb-gray-300 mt-1"}>{f.description}</div>
            </div>
          }
        >
          <Badge variant={"gray"} className={"h-[34px] cursor-help"}>
            {f.icon}
            <span className="font-medium text-xs">{f.label}</span>
          </Badge>
        </FullTooltip>
      ))}
    </div>
  );
}

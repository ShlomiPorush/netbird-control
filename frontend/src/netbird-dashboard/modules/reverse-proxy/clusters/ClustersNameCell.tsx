// Modified by netbird-control on 2026-12-05. See NOTICE.md.
import CopyToClipboardText from "@nb/components/CopyToClipboardText";
import TextWithTooltip from "@nb/components/ui/TextWithTooltip";
import CircleIcon from "@nb/assets/icons/CircleIcon";
import { ClusterTypeIndicator } from "@nb/modules/reverse-proxy/clusters/ClusterTypeIndicator";
import type { ProxyCluster } from "@/lib/types";

type Props = {
  cluster: ProxyCluster;
};

export default function ClustersNameCell({ cluster }: Readonly<Props>) {
  return (
    <div className="flex items-center gap-2.5 ml-2 min-w-0">
      <CircleIcon
        active={cluster.online}
        size={8}
        inactiveDot={"gray"}
        className={"shrink-0"}
      />
      <span className={"sr-only"}>{cluster.online ? "Online" : "Offline"}</span>
      <CopyToClipboardText
        message={`${cluster.address} has been copied to clipboard`}
        className={"min-w-0"}
      >
        <TextWithTooltip
          text={cluster.address || "-"}
          className={"font-medium"}
          fluid={true}
        />
      </CopyToClipboardText>
      <ClusterTypeIndicator cluster={cluster} />
    </div>
  );
}

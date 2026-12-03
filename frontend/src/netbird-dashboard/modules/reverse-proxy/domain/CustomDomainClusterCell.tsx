// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Badge from "@nb/components/Badge";
import TextWithTooltip from "@nb/components/ui/TextWithTooltip";
import { Globe, Server } from "lucide-react";
import type { ProxyDomain } from "@/lib/types";

type Props = {
  domain: ProxyDomain;
};

export default function CustomDomainClusterCell({ domain }: Readonly<Props>) {
  if (!domain.cluster) {
    return (
      <div className="flex items-center gap-2">
        <Badge variant="gray" className="font-normal">
          <Globe size={12} />
          All
        </Badge>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 min-w-0">
      <Badge variant={"gray"} className={"font-normal min-w-0 max-w-full"}>
        <Server size={11} className={"text-nb-gray-400 shrink-0"} />
        <TextWithTooltip text={domain.cluster} fluid={true} />
      </Badge>
    </div>
  );
}

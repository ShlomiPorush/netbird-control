// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import { cn } from "@nb/utils/helpers";
import { ChevronDown, ChevronRightIcon } from "lucide-react";
import Badge from "@nb/components/Badge";
import ExternalLinkText from "@nb/components/ExternalLinkText";
import CopyToClipboardText from "@nb/components/CopyToClipboardText";
import TextWithTooltip from "@nb/components/ui/TextWithTooltip";
import ReverseProxyClusterCell from "@nb/modules/reverse-proxy/table/ReverseProxyClusterCell";
import { isL4Service } from "@nb/modules/reverse-proxy/table/ReverseProxyTypeCell";
import type { ProxyCluster, ProxyService } from "@/lib/types";

type Props = {
  reverseProxy: ProxyService;
  clusters: ProxyCluster[];
  showChevron?: boolean;
  fluid?: boolean;
};

export const hasExpandableTargets = (reverseProxy: ProxyService) =>
  !isL4Service(reverseProxy) && (reverseProxy.targetsDetail?.length ?? 0) > 0;

export const pathOverrideCount = (reverseProxy: ProxyService) =>
  (reverseProxy.targetsDetail ?? []).filter((t) => t.accessAction).length;

export function PathOverrideBadge({ count }: { count: number }) {
  if (count < 1) return null;
  return (
    <Badge variant={"netbird"} size={"xs"} className={"shrink-0"}>
      {count} Path Override{count === 1 ? "" : "s"}
    </Badge>
  );
}

export default function ReverseProxyNameCell({
  reverseProxy,
  clusters,
  showChevron = true,
  fluid = false,
}: Readonly<Props>) {
  const displayDomain = reverseProxy.domain || reverseProxy.name || "";
  const isL4 = isL4Service(reverseProxy);
  const portSuffix =
    isL4 && reverseProxy.listenPort ? `:${reverseProxy.listenPort}` : "";
  const expandable = hasExpandableTargets(reverseProxy);

  const domainText = fluid ? (
    <TextWithTooltip
      text={`${displayDomain}${portSuffix}`}
      className={cn("font-medium", isL4 && "font-mono")}
      fluid={true}
    />
  ) : (
    <span className={cn("font-medium truncate", isL4 && "font-mono")}>
      {displayDomain}
      {portSuffix}
    </span>
  );

  const domainNode = displayDomain ? (
    !isL4 && reverseProxy.domain ? (
      <ExternalLinkText
        href={`https://${reverseProxy.domain}`}
        truncate={fluid}
      >
        {domainText}
      </ExternalLinkText>
    ) : (
      <CopyToClipboardText
        className={cn(fluid && "min-w-0")}
        textToCopy={`${displayDomain}${portSuffix}`}
      >
        {domainText}
      </CopyToClipboardText>
    )
  ) : null;

  return (
    <div
      className={cn(
        "flex items-center",
        showChevron ? "gap-6" : "gap-2.5",
        fluid
          ? "min-w-0"
          : showChevron
            ? "min-w-[270px] max-w-[270px]"
            : "min-w-[200px]",
      )}
      data-name-cell
    >
      {showChevron && (
        <>
          <ChevronRightIcon
            size={20}
            className={cn(
              "group-data-[accordion=opened]/accordion:hidden text-nb-gray-400 shrink-0",
              !expandable && "cursor-default opacity-0",
            )}
          />
          <ChevronDown
            size={20}
            className={cn(
              "group-data-[accordion=closed]/accordion:hidden text-nb-gray-400 shrink-0",
              !expandable && "cursor-default opacity-0",
            )}
          />
        </>
      )}
      <div
        className={"gap-3 dark:text-neutral-300 text-neutral-500 min-w-0 flex"}
      >
        <div className={"flex flex-col min-w-0"}>
          <div
            className={cn(
              "font-medium flex gap-2 items-center justify-start",
              fluid && "min-w-0",
            )}
          >
            {domainNode}
          </div>
          <div
            className={
              "text-nb-gray-400 font-light flex items-center gap-2 min-w-0 text-[0.8rem]"
            }
          >
            <ReverseProxyClusterCell
              reverseProxy={reverseProxy}
              clusters={clusters}
              compact={true}
            />
            <PathOverrideBadge count={pathOverrideCount(reverseProxy)} />
          </div>
        </div>
      </div>
    </div>
  );
}

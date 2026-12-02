// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Badge from "@nb/components/Badge";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@nb/components/Tooltip";
import { Server } from "lucide-react";
import EmptyRow from "@nb/modules/common-table-rows/EmptyRow";
import { ReverseProxyTargetDevice } from "@nb/modules/reverse-proxy/targets/ReverseProxyTargetDevice";
import type { ProxyService } from "@/lib/types";

type Props = {
  reverseProxy: ProxyService;
};

export default function ReverseProxyTargetsCell({
  reverseProxy,
}: Readonly<Props>) {
  const targetsCount = reverseProxy.targets ?? 0;
  const details = reverseProxy.targetsDetail ?? [];
  const addresses = reverseProxy.targetList ?? [];

  if (targetsCount < 1) return <EmptyRow />;

  return (
    <div className={"flex gap-3"} data-targets-cell>
      <TooltipProvider>
        <Tooltip delayDuration={1}>
          <TooltipTrigger asChild={true}>
            <Badge variant={"gray"} useHover={true} className={"cursor-help"}>
              <Server size={14} />
              <div>
                <span className={"font-medium text-xs"}>{targetsCount}</span>
              </div>
            </Badge>
          </TooltipTrigger>
          <TooltipContent className={"p-2 w-fit max-w-md"}>
            <div className={"flex flex-col gap-1 items-start w-fit"}>
              {details.length > 0
                ? details.map((target, i) => (
                    <ReverseProxyTargetDevice
                      key={`${target.name}-${i}`}
                      target={target}
                      address={target.destination || target.sub}
                      wrapperClassName={"h-auto w-fit"}
                    />
                  ))
                : addresses.map((address, i) => (
                    <span
                      key={`${address}-${i}`}
                      className={"font-mono text-xs text-nb-gray-200 px-1 py-0.5"}
                    >
                      {address}
                    </span>
                  ))}
            </div>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    </div>
  );
}

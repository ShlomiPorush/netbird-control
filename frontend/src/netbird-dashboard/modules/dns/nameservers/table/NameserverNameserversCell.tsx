// Modified by netbird-control on 2026-12-18. See NOTICE.md.
import Badge from "@nb/components/Badge";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@nb/components/Tooltip";
import { Server } from "lucide-react";
import React from "react";
import { NameserverGroup } from "@nb/interfaces/Nameserver";

type Props = {
  ns: NameserverGroup;
};
export default function NameserverNameserversCell({ ns }: Props) {
  const nameservers = ns.nameservers ?? [];

  if (nameservers.length > 3) {
    return (
      <div className={"flex"}>
        <TooltipProvider>
          <Tooltip delayDuration={1}>
            <TooltipTrigger asChild={true}>
              <Badge variant={"gray"} className={"font-mono cursor-help"}>
                <Server size={10} className={"mr-1"} />
                {nameservers.length} Servers
              </Badge>
            </TooltipTrigger>
            <TooltipContent className={"p-3"}>
              <div className={"flex flex-col gap-1.5 items-start max-w-sm"}>
                {nameservers.map((server) => (
                  <Badge
                    key={server.ip}
                    variant={"gray"}
                    className={"font-mono"}
                  >
                    <Server size={10} className={"mr-1"} />
                    {server.ip}
                  </Badge>
                ))}
              </div>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>
    );
  }

  return (
    <div className={"flex gap-2"}>
      {nameservers.map((server) => (
        <Badge key={server.ip} variant={"gray"} className={"font-mono"}>
          <Server size={10} className={"mr-1"} />
          {server.ip}
        </Badge>
      ))}
    </div>
  );
}

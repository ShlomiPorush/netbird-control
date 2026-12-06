// Modified by netbird-control on 2026-12-01. See NOTICE.md.
import CopyToClipboardText from "@nb/components/CopyToClipboardText";
import FullTooltip from "@nb/components/FullTooltip";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@nb/components/Popover";
import { cn } from "@nb/utils/helpers";
import { isEmpty } from "lodash";
import { GlobeIcon } from "lucide-react";
import RoundedFlag from "@nb/assets/countries/RoundedFlag";
import type { Peer } from "@/lib/types";
import { useTapInsteadOfHover } from "@/lib/useTapInsteadOfHover";
import { PeerAddressTooltipContent } from "@nb/modules/peers/PeerAddressTooltipContent";

type Props = {
  peer: Peer;
  fluid?: boolean;
};

// shortDnsLabel returns the leading segment of a DNS label
// ("misha.netbird.selfhosted" → "misha"). The base domain is operator-
// configurable so we keep everything before the first dot rather than
// trying to strip a known suffix. The full label still lands on the
// clipboard via CopyToClipboardText's textToCopy prop.
function shortDnsLabel(label: string | undefined | null): string {
  if (!label) return "";
  const dot = label.indexOf(".");
  return dot === -1 ? label : label.slice(0, dot);
}

export default function PeerAddressCell({ peer, fluid = false }: Props) {
  const shortLabel = shortDnsLabel(peer.dns_label);
  const tap = useTapInsteadOfHover();
  const cell = (
      <div
        className={cn(
          "flex gap-2.5 items-center group/cell transition-all hover:bg-nb-gray-800/10 py-2 px-3 rounded-md cursor-default",
          fluid ? "min-w-0" : "max-w-[300px]",
        )}
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
        }}
      >
        <div
          className={cn(
            "flex items-center justify-center rounded-full h-3 w-3 shrink-0 relative -top-[0.5rem]",
          )}
        >
          {isEmpty(peer.country_code) || !peer.country_code ? (
            <GlobeIcon size={16} className={"text-nb-gray-300"} />
          ) : (
            <RoundedFlag country={peer.country_code} size={12} />
          )}
        </div>
        <div className="flex flex-col gap-0 text-nb-gray-300 dark:text-neutral-300 font-light truncate">
          <CopyToClipboardText
            message={"DNS label has been copied to your clipboard"}
            textToCopy={peer.dns_label}
          >
            <span className={"font-normal truncate"}>{shortLabel}</span>
          </CopyToClipboardText>
          <CopyToClipboardText
            message={"IP address has been copied to your clipboard"}
          >
            <span
              className={"text-nb-gray-400 font-mono font-thin text-xs"}
            >
              {peer.ip}
            </span>
          </CopyToClipboardText>
        </div>
      </div>
  );
  if (tap) {
    return (
      <Popover>
        <PopoverTrigger asChild>
          <button
            type={"button"}
            className={cn(
              "flex gap-2.5 items-center py-2 px-3 rounded-md text-left text-sm",
              fluid ? "max-w-full min-w-0" : "max-w-[300px]",
            )}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={
                "flex items-center justify-center rounded-full h-3 w-3 shrink-0 relative -top-[0.5rem]"
              }
            >
              {peer.country_code ? (
                <RoundedFlag country={peer.country_code} size={12} />
              ) : (
                <GlobeIcon size={16} className={"text-nb-gray-300"} />
              )}
            </div>
            <div className="flex flex-col gap-0 text-nb-gray-300 dark:text-neutral-300 font-light truncate">
              <span className={"font-normal truncate"}>{shortLabel}</span>
              <span className={"text-nb-gray-400 font-mono font-thin text-xs"}>
                {peer.ip}
              </span>
            </div>
          </button>
        </PopoverTrigger>
        <PopoverContent side={"top"} className={"p-0 w-auto max-w-[90vw]"}>
          <PeerAddressTooltipContent peer={peer} />
        </PopoverContent>
      </Popover>
    );
  }
  return (
    <FullTooltip
      side={"top"}
      interactive={true}
      delayDuration={250}
      skipDelayDuration={100}
      contentClassName={"p-0"}
      className={fluid ? "max-w-full" : undefined}
      content={<PeerAddressTooltipContent peer={peer} />}
    >
      {cell}
    </FullTooltip>
  );
}

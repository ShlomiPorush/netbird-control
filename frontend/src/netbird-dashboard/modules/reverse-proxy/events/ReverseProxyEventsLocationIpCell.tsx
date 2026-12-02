// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import CopyToClipboardText from "@nb/components/CopyToClipboardText";
import FullTooltip from "@nb/components/FullTooltip";
import { cn } from "@nb/utils/helpers";
import { FlagIcon, GlobeIcon } from "lucide-react";
import RoundedFlag from "@nb/assets/countries/RoundedFlag";
import { ListItem } from "@nb/components/ListItem";
import type { ProxyAccessLog } from "@/lib/types";

type Props = {
  event: ProxyAccessLog;
  countryName?: (code: string) => string;
};

export const ReverseProxyEventsLocationIpCell = ({
  event,
  countryName,
}: Props) => {
  const country = event.country_code
    ? (countryName?.(event.country_code) ?? event.country_code)
    : "";
  const region = [event.city_name, country].filter(Boolean).join(", ");

  return (
    <FullTooltip
      side={"top"}
      interactive={true}
      delayDuration={250}
      skipDelayDuration={100}
      disabled={!region}
      contentClassName={"p-0"}
      content={
        <div
          className={"text-xs flex flex-col"}
          onClick={(e) => {
            e.stopPropagation();
            e.preventDefault();
          }}
        >
          <ListItem
            icon={<FlagIcon size={14} />}
            label={"Region"}
            value={
              <CopyToClipboardText
                iconAlignment={"right"}
                message={"Region has been copied to your clipboard"}
                alwaysShowIcon={true}
              >
                {region}
              </CopyToClipboardText>
            }
          />
        </div>
      }
    >
      <div
        className={cn(
          "flex gap-2.5 items-center group/cell transition-all hover:bg-nb-gray-800/10 py-2 px-3 rounded-md cursor-default",
        )}
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
        }}
      >
        <div className="flex items-center justify-center shrink-0">
          {event.country_code ? (
            <RoundedFlag country={event.country_code} size={12} />
          ) : (
            <GlobeIcon size={13} className={"text-nb-gray-300"} />
          )}
        </div>
        <CopyToClipboardText
          message={"IP address has been copied to your clipboard"}
        >
          <span className={"text-nb-gray-200 font-mono text-[0.82rem]"}>
            {event.source_ip || "-"}
          </span>
        </CopyToClipboardText>
      </div>
    </FullTooltip>
  );
};

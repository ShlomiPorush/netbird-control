// Modified by netbird-control on 2026-12-01. See NOTICE.md.
import CopyToClipboardText from "@nb/components/CopyToClipboardText";
import { ListItem } from "@nb/components/ListItem";
import { FlagIcon, GlobeIcon, MapPin, NetworkIcon } from "lucide-react";
import { useMemo } from "react";
import type { Peer } from "@/lib/types";

type Props = {
  peer: Peer;
};

export const countryName = (code?: string) => {
  if (!code) return "";
  try {
    return (
      new Intl.DisplayNames(["en"], { type: "region" }).of(
        code.toUpperCase(),
      ) ?? code
    );
  } catch {
    return code;
  }
};

export const PeerAddressTooltipContent = ({ peer }: Props) => {
  const countryText = useMemo(() => {
    if (peer.geo) return peer.geo;
    return [peer.country || countryName(peer.country_code), peer.city]
      .filter(Boolean)
      .join(", ");
  }, [peer.geo, peer.country, peer.country_code, peer.city]);

  return (
    <div
      className={"text-xs flex flex-col"}
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
      }}
    >
      <ListItem
        icon={<MapPin size={14} />}
        label={"NetBird IP"}
        value={
          <CopyToClipboardText
            iconAlignment={"right"}
            message={"NetBird IP has been copied to your clipboard"}
            alwaysShowIcon={true}
          >
            {peer.ip}
          </CopyToClipboardText>
        }
      />
      <ListItem
        icon={<NetworkIcon size={14} />}
        label={"Public IP"}
        value={
          <CopyToClipboardText
            iconAlignment={"right"}
            message={"Public IP has been copied to your clipboard"}
            alwaysShowIcon={true}
          >
            {peer.connection_ip}
          </CopyToClipboardText>
        }
      />
      <ListItem
        icon={<GlobeIcon size={14} />}
        label={"Domain"}
        value={
          <div className={"text-right flex flex-col gap-[6px]"}>
            <CopyToClipboardText
              iconAlignment={"right"}
              message={"DNS label has been copied to your clipboard"}
              className={"text-right justify-end"}
              alwaysShowIcon={true}
            >
              {peer.dns_label}
            </CopyToClipboardText>

          </div>
        }
      />
      <ListItem
        icon={<FlagIcon size={14} />}
        label={"Region"}
        value={
          <CopyToClipboardText
            iconAlignment={"right"}
            message={"Region has been copied to your clipboard"}
            alwaysShowIcon={true}
          >
            {countryText}
          </CopyToClipboardText>
        }
      />
    </div>
  );
};

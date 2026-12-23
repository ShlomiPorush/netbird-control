// Modified by netbird-control on 2026-12-18. See NOTICE.md.
import { ToggleSwitch } from "@nb/components/ToggleSwitch";
import { DNSZone } from "@nb/interfaces/DNS";
import { useDNSZones } from "@nb/modules/dns/zones/DNSZonesProvider";

type Props = {
  zone: DNSZone;
};

export const DNSZonesSearchDomainCell = ({ zone }: Props) => {
  const { busy, changeZone } = useDNSZones();

  return (
    <div className={"flex min-w-[0px]"}>
      <ToggleSwitch
        disabled={busy}
        checked={zone?.enable_search_domain}
        size={"small"}
        aria-label={`Search domain for ${zone.domain}`}
        data-testid="dns-zone-search-domain-toggle"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          void changeZone(
            zone,
            { enable_search_domain: !zone.enable_search_domain },
            "Search Domain Change Failed",
          );
        }}
      />
    </div>
  );
};

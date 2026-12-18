// Modified by netbird-control on 2026-12-18. See NOTICE.md.
import { ToggleSwitch } from "@nb/components/ToggleSwitch";
import * as React from "react";
import { usePermissions } from "@nb/contexts/PermissionsProvider";
import { DNSZone } from "@nb/interfaces/DNS";
import { useDNSZones } from "@nb/modules/dns/zones/DNSZonesProvider";

type Props = {
  zone: DNSZone;
};

export const DNSZonesSearchDomainCell = ({ zone }: Props) => {
  const { permission } = usePermissions();
  const { updateZone } = useDNSZones();

  return (
    <div className={"flex min-w-[0px]"}>
      <ToggleSwitch
        disabled={!permission?.dns?.update}
        checked={zone?.enable_search_domain}
        size={"small"}
        data-testid="dns-zone-search-domain-toggle"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          updateZone({
            ...zone,
            enable_search_domain: !zone.enable_search_domain,
          });
        }}
      />
    </div>
  );
};

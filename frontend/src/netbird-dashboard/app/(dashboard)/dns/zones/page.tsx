// Modified by netbird-control on 2026-12-18. See NOTICE.md.
"use client";

import InlineLink from "@nb/components/InlineLink";
import Paragraph from "@nb/components/Paragraph";
import { usePortalElement } from "@nb/hooks/usePortalElement";
import { ExternalLinkIcon } from "lucide-react";
import { DNS_ZONE_DOCS_LINK } from "@nb/interfaces/DNS";
import { DNSZonesProvider } from "@nb/modules/dns/zones/DNSZonesProvider";
import DNSZonesTable from "@nb/modules/dns/zones/table/DNSZonesTable";
import { useDnsZones } from "@/lib/queries";

export default function DNSZonePage() {
  const { data: zones, isPending, error, refetch } = useDnsZones();

  const { ref: headingRef, portalTarget } =
    usePortalElement<HTMLHeadingElement>();

  return (
    <>
      <div className={"p-default py-6"}>
        <h1 ref={headingRef}>Zones</h1>
        <Paragraph>
          Manage DNS zones to control domain name resolution for your network.{" "}
          <InlineLink href={DNS_ZONE_DOCS_LINK} target={"_blank"}>
            Learn more
            <ExternalLinkIcon size={12} />
          </InlineLink>
        </Paragraph>
      </div>

      <DNSZonesProvider>
        <DNSZonesTable
          isLoading={isPending}
          headingTarget={portalTarget}
          data={zones}
          loadError={error?.message}
          onRefresh={() => {
            refetch().catch(() => undefined);
          }}
        />
      </DNSZonesProvider>
    </>
  );
}

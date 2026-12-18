// Modified by netbird-control on 2026-12-18. See NOTICE.md.
"use client";

import InlineLink from "@nb/components/InlineLink";
import Paragraph from "@nb/components/Paragraph";
import SkeletonTable from "@nb/components/skeletons/SkeletonTable";
import { RestrictedAccess } from "@nb/components/ui/RestrictedAccess";
import { usePortalElement } from "@nb/hooks/usePortalElement";
import useFetchApi from "@nb/utils/api";
import { ExternalLinkIcon } from "lucide-react";
import React, { lazy, Suspense } from "react";
import { usePermissions } from "@nb/contexts/PermissionsProvider";
import { DNS_ZONE_DOCS_LINK, DNSZone } from "@nb/interfaces/DNS";
import PageContainer from "@nb/layouts/PageContainer";
import { DNSZonesProvider } from "@nb/modules/dns/zones/DNSZonesProvider";

const DNSZonesTable = lazy(
  () => import("@nb/modules/dns/zones/table/DNSZonesTable"),
);

export default function DNSZonePage() {
  const { permission } = usePermissions();

  const { data: zones, isLoading } = useFetchApi<DNSZone[]>("/dns/zones");

  const { ref: headingRef, portalTarget } =
    usePortalElement<HTMLHeadingElement>();

  return (
    <PageContainer>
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

      <RestrictedAccess page={"DNS Zones"} hasAccess={permission?.dns?.read}>
        <Suspense fallback={<SkeletonTable />}>
          <DNSZonesProvider>
            <DNSZonesTable
              isLoading={isLoading}
              headingTarget={portalTarget}
              data={zones}
            />
          </DNSZonesProvider>
        </Suspense>
      </RestrictedAccess>
    </PageContainer>
  );
}

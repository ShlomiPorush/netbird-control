// Modified by netbird-control on 2026-12-03. See NOTICE.md.
"use client";

import Paragraph from "@nb/components/Paragraph";
import { usePortalElement } from "@nb/hooks/usePortalElement";
import { TenantsProvider } from "@nb/cloud/msp/contexts/TenantsProvider";
import { MSPTenantDocsLink } from "@nb/cloud/msp/MSPTenantDocsLink";
import MSPTenantsTable from "@nb/cloud/msp/MSPTenantsTable";
import { MspGate } from "@/components/tenants/MspGate";
import { useMspTenants } from "@/lib/queries";

export default function TenantsPage() {
  const { ref: headingRef, portalTarget } =
    usePortalElement<HTMLHeadingElement>();

  return (
    <>
      <div className={"p-default py-6"}>
        <h1 ref={headingRef}>Tenants</h1>
        <Paragraph>
          A list of all tenants and their subscription details. Use this view to
          manage accounts, plans and permissions.
        </Paragraph>
        <Paragraph>
          <MSPTenantDocsLink />
          in our documentation.
        </Paragraph>
      </div>
      <MspGate>
        <TenantsPageContent headingTarget={portalTarget} />
      </MspGate>
    </>
  );
}

const TenantsPageContent = ({
  headingTarget,
}: {
  headingTarget: HTMLHeadingElement | null;
}) => {
  const { data: tenants, isPending, isFetching, error } = useMspTenants();

  return (
    <TenantsProvider>
      <MSPTenantsTable
        isLoading={isPending && !error}
        isFetching={isFetching}
        error={error}
        headingTarget={headingTarget}
        tenants={tenants}
      />
    </TenantsProvider>
  );
};

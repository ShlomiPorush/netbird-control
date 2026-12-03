// Modified by netbird-control on 2026-12-03. See NOTICE.md.
"use client";

import Paragraph from "@nb/components/Paragraph";
import SkeletonTable from "@nb/components/skeletons/SkeletonTable";
import FullScreenLoading from "@nb/components/ui/FullScreenLoading";
import { RestrictedAccess } from "@nb/components/ui/RestrictedAccess";
import { usePortalElement } from "@nb/hooks/usePortalElement";
import useRedirect from "@nb/hooks/useRedirect";
import useFetchApi from "@nb/utils/api";
import React, { Suspense, useMemo } from "react";
import { useMSP } from "@nb/cloud/msp/contexts/MSPProvider";
import { TenantsProvider } from "@nb/cloud/msp/contexts/TenantsProvider";
import { Tenant } from "@nb/cloud/msp/interfaces/Tenant";
import { MSPTenantDocsLink } from "@nb/cloud/msp/MSPTenantDocsLink";
import MSPTenantsTable from "@nb/cloud/msp/MSPTenantsTable";
import { usePermissions } from "@nb/contexts/PermissionsProvider";
import { useLoggedInUser } from "@nb/contexts/UsersProvider";
import { User } from "@nb/interfaces/User";
import PageContainer from "@nb/layouts/PageContainer";

export default function TenantsPage() {
  const { isActive, isMSPInMSPContext, isMspInfoLoading } = useMSP();
  const { isOwnerOrAdmin } = useLoggedInUser();

  const show = useMemo(() => {
    if (!isActive) return false;
    return isMSPInMSPContext && isOwnerOrAdmin;
  }, [isActive, isMSPInMSPContext, isOwnerOrAdmin]);

  if (isMspInfoLoading) return <FullScreenLoading fullScreen={false} />;
  if (!show) return <Redirect />;
  return <TenantsPageContent />;
}

const Redirect = () => {
  useRedirect("/peers");
  return <FullScreenLoading fullScreen={false} />;
};

const TenantsPageContent = () => {
  const { permission } = usePermissions();
  const { data: tenants, isLoading } = useFetchApi<Tenant[]>(
    "/integrations/msp/tenants",
  );
  const { ref: headingRef, portalTarget } =
    usePortalElement<HTMLHeadingElement>();

  useFetchApi<User[]>("/users", true);

  return (
    <PageContainer>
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
      <RestrictedAccess page={"Tenants"} hasAccess={permission.tenants.read}>
        <Suspense fallback={<SkeletonTable />}>
          <TenantsProvider>
            <MSPTenantsTable
              isLoading={isLoading}
              headingTarget={portalTarget}
              tenants={tenants}
            />
          </TenantsProvider>
        </Suspense>
      </RestrictedAccess>
    </PageContainer>
  );
};

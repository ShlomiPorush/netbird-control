// Modified by netbird-control on 2026-12-02. See NOTICE.md.
"use client";

import InlineLink from "@nb/components/InlineLink";
import Paragraph from "@nb/components/Paragraph";
import SkeletonTable from "@nb/components/skeletons/SkeletonTable";
import { RestrictedAccess } from "@nb/components/ui/RestrictedAccess";
import { usePortalElement } from "@nb/hooks/usePortalElement";
import useFetchApi from "@nb/utils/api";
import { ExternalLinkIcon } from "lucide-react";
import React, { lazy, Suspense } from "react";
import GroupsProvider from "@nb/contexts/GroupsProvider";
import { usePermissions } from "@nb/contexts/PermissionsProvider";
import PoliciesProvider from "@nb/contexts/PoliciesProvider";
import { Policy } from "@nb/interfaces/Policy";
import PageContainer from "@nb/layouts/PageContainer";

const AccessControlTable = lazy(
  () => import("@nb/modules/access-control/table/AccessControlTable"),
);
export default function AccessControlPage() {
  const { permission } = usePermissions();

  const { data: policies, isLoading } = useFetchApi<Policy[]>("/policies");

  const { ref: headingRef, portalTarget } =
    usePortalElement<HTMLHeadingElement>();

  return (
    <PageContainer>
      <GroupsProvider>
        <div className={"p-default py-6"}>
          <h1 ref={headingRef}>Access Control Policies</h1>
          <Paragraph>
            Policies connect users and agents to your network resources,
            controlling what each identity can reach.{" "}
            <InlineLink
              href={"https://docs.netbird.io/how-to/manage-network-access"}
              target={"_blank"}
            >
              Learn more
              <ExternalLinkIcon size={12} />
            </InlineLink>
          </Paragraph>
        </div>

        <RestrictedAccess
          page={"Access Control"}
          hasAccess={permission.policies.read}
        >
          <PoliciesProvider>
            <Suspense fallback={<SkeletonTable />}>
              <AccessControlTable
                isLoading={isLoading}
                policies={policies}
                headingTarget={portalTarget}
              />
            </Suspense>
          </PoliciesProvider>
        </RestrictedAccess>
      </GroupsProvider>
    </PageContainer>
  );
}

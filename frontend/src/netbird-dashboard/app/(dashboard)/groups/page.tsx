// Modified by netbird-control on 2026-12-02. See NOTICE.md.
"use client";

import Paragraph from "@nb/components/Paragraph";
import SkeletonTable from "@nb/components/skeletons/SkeletonTable";
import { RestrictedAccess } from "@nb/components/ui/RestrictedAccess";
import { usePortalElement } from "@nb/hooks/usePortalElement";
import { ExternalLinkIcon } from "lucide-react";
import React, { lazy, Suspense } from "react";
import Breadcrumbs from "@nb/components/Breadcrumbs";
import InlineLink from "@nb/components/InlineLink";
import { usePermissions } from "@nb/contexts/PermissionsProvider";
import PageContainer from "@nb/layouts/PageContainer";

const GroupsTable = lazy(() => import("@nb/modules/groups/table/GroupsTable"));

export default function GroupsPage() {
  const { permission } = usePermissions();
  const { ref: headingRef, portalTarget } =
    usePortalElement<HTMLHeadingElement>();

  return (
    <PageContainer>
      <div className={"p-default py-6"}>
        <h1 ref={headingRef}>Groups</h1>
        <Paragraph>
          Organize peers, users and resources into groups to manage access.{" "}
          <InlineLink
            href={"https://docs.netbird.io/how-to/manage-network-access"}
            target={"_blank"}
          >
            Learn more
            <ExternalLinkIcon size={12} />
          </InlineLink>
        </Paragraph>
      </div>
      <RestrictedAccess hasAccess={permission.groups.read} page={"Groups"}>
        <Suspense fallback={<SkeletonTable />}>
          <GroupsTable headingTarget={portalTarget} />
        </Suspense>
      </RestrictedAccess>
    </PageContainer>
  );
}

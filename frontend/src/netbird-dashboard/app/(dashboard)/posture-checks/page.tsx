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
import { PostureCheck } from "@nb/interfaces/PostureCheck";
import PageContainer from "@nb/layouts/PageContainer";

const PostureCheckTable = lazy(
  () => import("@nb/modules/posture-checks/table/PostureCheckTable"),
);
export default function PostureChecksPage() {
  const { permission } = usePermissions();
  const { data: postureChecks, isLoading } =
    useFetchApi<PostureCheck[]>("/posture-checks");

  const { ref: headingRef, portalTarget } =
    usePortalElement<HTMLHeadingElement>();

  return (
    <PageContainer>
      <GroupsProvider>
        <div className={"p-default py-6"}>
          <h1 ref={headingRef}>Posture Checks</h1>
          <Paragraph>
            Use posture checks to further restrict access in your network.{" "}
            <InlineLink
              href={"https://docs.netbird.io/how-to/manage-posture-checks"}
              target={"_blank"}
            >
              Learn more
              <ExternalLinkIcon size={12} />
            </InlineLink>
          </Paragraph>
        </div>

        <RestrictedAccess
          page={"Posture Checks"}
          hasAccess={permission.policies.read}
        >
          <PoliciesProvider>
            <Suspense fallback={<SkeletonTable />}>
              <PostureCheckTable
                headingTarget={portalTarget}
                isLoading={isLoading}
                postureChecks={postureChecks}
              />
            </Suspense>
          </PoliciesProvider>
        </RestrictedAccess>
      </GroupsProvider>
    </PageContainer>
  );
}

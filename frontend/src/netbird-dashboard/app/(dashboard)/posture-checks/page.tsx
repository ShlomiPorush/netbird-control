// Modified by netbird-control on 2026-12-02. See NOTICE.md.
"use client";

import InlineLink from "@nb/components/InlineLink";
import Paragraph from "@nb/components/Paragraph";
import { usePortalElement } from "@nb/hooks/usePortalElement";
import { ExternalLinkIcon } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import AccessControlModal from "@nb/modules/access-control/AccessControlModal";
import PostureCheckTable from "@nb/modules/posture-checks/table/PostureCheckTable";
import { postureCheckRows } from "@/components/posture-checks/postureCheckRows";
import { useNetbirdRefresh } from "@/lib/mutations";
import { usePolicies, usePostureChecks } from "@/lib/queries";
import type { Policy } from "@/lib/types";

export default function PostureChecksPage() {
  const { data: postureChecks, isPending, error } = usePostureChecks();
  const { data: policies } = usePolicies();
  const refresh = useNetbirdRefresh();
  const [policy, setPolicy] = useState<Policy>();

  const rows = useMemo(
    () =>
      postureChecks ? postureCheckRows(postureChecks, policies) : undefined,
    [postureChecks, policies],
  );

  const openPolicy = useCallback((next: Policy) => setPolicy(next), []);

  const { ref: headingRef, portalTarget } =
    usePortalElement<HTMLHeadingElement>();

  return (
    <>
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

      <PostureCheckTable
        headingTarget={portalTarget}
        isLoading={isPending}
        rows={rows}
        loadError={postureChecks || !error ? undefined : error.message}
        onRefresh={() => {
          refresh.mutateAsync().catch(() => undefined);
        }}
        onOpenPolicy={openPolicy}
      />

      <AccessControlModal
        open={!!policy}
        onOpenChange={(open) => {
          if (!open) setPolicy(undefined);
        }}
        policy={policy}
        initialTab={"posture_checks"}
      />
    </>
  );
}

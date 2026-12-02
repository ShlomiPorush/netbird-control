// Modified by netbird-control on 2026-12-02. See NOTICE.md.
"use client";

import InlineLink from "@nb/components/InlineLink";
import Paragraph from "@nb/components/Paragraph";
import { usePortalElement } from "@nb/hooks/usePortalElement";
import { ExternalLinkIcon } from "lucide-react";
import { useMemo } from "react";
import AccessControlTable from "@nb/modules/access-control/table/AccessControlTable";
import { policyRows } from "@/components/policies/policyRules";
import { useNetbirdRefresh } from "@/lib/mutations";
import { usePolicies } from "@/lib/queries";

export default function AccessControlPage() {
  const { data: policies, isPending, error, refetch } = usePolicies();
  const refresh = useNetbirdRefresh();
  const rows = useMemo(
    () => (policies ? policyRows(policies) : undefined),
    [policies],
  );

  const { ref: headingRef, portalTarget } =
    usePortalElement<HTMLHeadingElement>();

  return (
    <>
      <div className={"p-default py-6"}>
        <h1 ref={headingRef}>Access Control Policies</h1>
        <Paragraph>
          Access control policies allow connections between groups of peers and
          resources by specific protocol and ports.{" "}
          <InlineLink
            href={"https://docs.netbird.io/how-to/manage-network-access"}
            target={"_blank"}
          >
            Learn more
            <ExternalLinkIcon size={12} />
          </InlineLink>
        </Paragraph>
      </div>
      <AccessControlTable
        isLoading={isPending}
        rows={rows}
        loadError={policies || !error ? undefined : error.message}
        headingTarget={portalTarget}
        onRefresh={() => {
          refresh.mutateAsync().catch(() => undefined);
        }}
        onTidyClosed={() => {
          void refetch();
        }}
      />
    </>
  );
}

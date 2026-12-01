// Modified by netbird-control on 2026-12-02. See NOTICE.md.
"use client";

import Paragraph from "@nb/components/Paragraph";
import { usePortalElement } from "@nb/hooks/usePortalElement";
import { ExternalLinkIcon } from "lucide-react";
import InlineLink from "@nb/components/InlineLink";
import GroupsTable from "@nb/modules/groups/table/GroupsTable";
import { useNetbirdRefresh } from "@/lib/mutations";
import { useGroups } from "@/lib/queries";

export default function GroupsPage() {
  const { data: groups, isPending, error, refetch } = useGroups();
  const refresh = useNetbirdRefresh();
  const { ref: headingRef, portalTarget } =
    usePortalElement<HTMLHeadingElement>();

  return (
    <>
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
      <GroupsTable
        groups={groups}
        isLoading={isPending}
        loadError={groups || !error ? undefined : error.message}
        headingTarget={portalTarget}
        onRefresh={() => {
          refresh
            .mutateAsync()
            .catch(() => undefined)
            .then(() => refetch());
        }}
      />
    </>
  );
}

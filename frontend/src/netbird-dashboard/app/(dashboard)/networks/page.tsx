// Modified by netbird-control on 2026-12-02. See NOTICE.md.
"use client";

import InlineLink from "@nb/components/InlineLink";
import Paragraph from "@nb/components/Paragraph";
import { usePortalElement } from "@nb/hooks/usePortalElement";
import { ExternalLinkIcon } from "lucide-react";
import NetworksTable from "@nb/modules/networks/table/NetworksTable";
import { useNetbirdRefresh } from "@/lib/mutations";
import { useNetworks } from "@/lib/queries";

export default function Networks() {
  const { data: networks, isPending, error, refetch } = useNetworks();
  const refresh = useNetbirdRefresh();
  const { ref: headingRef, portalTarget } =
    usePortalElement<HTMLHeadingElement>();

  return (
    <>
      <div className={"p-default py-6"}>
        <h1 ref={headingRef}>Networks</h1>
        <Paragraph>
          Access internal resources in LANs and VPCs without installing NetBird
          on every machine.{" "}
          <InlineLink
            href={"https://docs.netbird.io/how-to/networks"}
            target={"_blank"}
          >
            Learn more
            <ExternalLinkIcon size={12} />
          </InlineLink>
        </Paragraph>
      </div>

      <NetworksTable
        data={networks}
        isLoading={isPending}
        loadError={networks || !error ? undefined : error.message}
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

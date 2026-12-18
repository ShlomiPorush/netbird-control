// Modified by netbird-control on 2026-12-18. See NOTICE.md.
"use client";

import InlineLink from "@nb/components/InlineLink";
import Paragraph from "@nb/components/Paragraph";
import { usePortalElement } from "@nb/hooks/usePortalElement";
import { ExternalLinkIcon } from "lucide-react";
import NameserverGroupTable from "@nb/modules/dns/nameservers/table/NameserverGroupTable";
import { useDnsNameservers } from "@/lib/queries";

export default function NameServers() {
  const { data: nameserverGroups, isPending, error, refetch } =
    useDnsNameservers();

  const { ref: headingRef, portalTarget } =
    usePortalElement<HTMLHeadingElement>();

  return (
    <>
      <div className={"p-default py-6"}>
        <h1 ref={headingRef}>Nameservers</h1>
        <Paragraph>
          Add nameservers for domain name resolution in your NetBird network.{" "}
          <InlineLink
            href={"https://docs.netbird.io/how-to/manage-dns-in-your-network"}
            target={"_blank"}
          >
            Learn more
            <ExternalLinkIcon size={12} />
          </InlineLink>
        </Paragraph>
      </div>

      <NameserverGroupTable
        nameserverGroups={nameserverGroups}
        isLoading={isPending}
        headingTarget={portalTarget}
        loadError={nameserverGroups || !error ? undefined : error.message}
        onRefresh={() => {
          refetch().catch(() => undefined);
        }}
      />
    </>
  );
}

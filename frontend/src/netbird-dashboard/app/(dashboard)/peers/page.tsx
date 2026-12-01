// Modified by netbird-control on 2026-12-01. See NOTICE.md.
"use client";

import InlineLink from "@nb/components/InlineLink";
import Paragraph from "@nb/components/Paragraph";
import { ExternalLinkIcon } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import PeersTable from "@nb/modules/peers/PeersTable";
import { KIND_META, parseKind } from "@/components/peers/peerFilters";
import { useViewer } from "@/contexts/ViewerContext";
import { useNetbirdRefresh } from "@/lib/mutations";
import { usePeers } from "@/lib/queries";
import type { PeerKind } from "@/lib/types";

export default function PeersPage() {
  const { restricted, tenantAdmin, can } = useViewer();
  // Device owners see their own devices only. Tenant Support inside a tenant
  // is a tenant admin there, and 'peers.all' or 'networks.manage' lift it too.
  const limited =
    restricted && !tenantAdmin && !can("peers.all") && !can("networks.manage");

  const [searchParams, setSearchParams] = useSearchParams();
  const kind = parseKind(searchParams.get("kind"));
  const [initialOnline] = useState<boolean | undefined>(() => {
    const status = searchParams.get("status");
    if (status === "online") return true;
    if (status === "offline") return false;
    return undefined;
  });

  const onKindChange = (next: PeerKind) => {
    setSearchParams(
      (params) => {
        const updated = new URLSearchParams(params);
        updated.set("kind", next);
        return updated;
      },
      { replace: true },
    );
  };

  const { data: peers, isLoading, refetch } = usePeers();
  const refresh = useNetbirdRefresh();

  const count = limited
    ? (peers?.length ?? 0)
    : (peers?.filter((p) => p.kind === kind).length ?? 0);
  const noun = limited
    ? count === 1
      ? "Device"
      : "Devices"
    : count === 1
      ? KIND_META[kind].singular
      : KIND_META[kind].label;

  return (
    <>
      <div className={"p-default py-6"}>
        <h1>
          {count} {noun}
        </h1>
        <Paragraph>
          {limited
            ? "Your devices connected to the network."
            : KIND_META[kind].desc}{" "}
          <InlineLink
            href={"https://docs.netbird.io/how-to/add-machines-to-your-network"}
            target={"_blank"}
          >
            Learn more
            <ExternalLinkIcon size={12} />
          </InlineLink>
        </Paragraph>
      </div>
      <PeersTable
        isLoading={isLoading}
        peers={peers}
        kind={limited ? undefined : kind}
        onKindChange={limited ? undefined : onKindChange}
        canManage={tenantAdmin}
        linkGroups={tenantAdmin}
        initialOnline={initialOnline}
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

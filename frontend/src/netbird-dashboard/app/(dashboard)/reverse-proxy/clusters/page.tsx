// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import InlineLink from "@nb/components/InlineLink";
import Paragraph from "@nb/components/Paragraph";
import { usePortalElement } from "@nb/hooks/usePortalElement";
import { ExternalLinkIcon } from "lucide-react";
import PageContainer from "@nb/layouts/PageContainer";
import ClustersTable from "@nb/modules/reverse-proxy/clusters/ClustersTable";
import {
  proxyPageState,
  ProxyNotAvailable,
  ProxyUnreachableCallout,
  useProxyStatusRefresh,
} from "@/components/proxy/ProxyPageStates";
import { useReverseProxyStatus } from "@/lib/queries";

const REVERSE_PROXY_CLUSTERS_DOCS_LINK =
  "https://docs.netbird.io/manage/reverse-proxy/bring-your-own-proxy#shared-and-account-clusters";

export default function ReverseProxyClustersPage() {
  const status = useReverseProxyStatus();
  const state = proxyPageState(status);
  const clusters = status.data?.clusters ?? [];
  const { refresh, refreshing } = useProxyStatusRefresh();
  const { ref: headingRef, portalTarget } =
    usePortalElement<HTMLHeadingElement>();

  const showTable =
    state === "loading" ||
    state === "ready" ||
    (state === "unreachable" && clusters.length > 0);

  return (
    <PageContainer>
      <div className={"p-default py-6"}>
        <h1 ref={headingRef}>Clusters</h1>
        <Paragraph>
          Proxy clusters route inbound traffic to your services. Shared clusters
          are run by NetBird; dedicated clusters serve this account only.{" "}
          <InlineLink href={REVERSE_PROXY_CLUSTERS_DOCS_LINK} target={"_blank"}>
            Learn more
            <ExternalLinkIcon size={12} />
          </InlineLink>
        </Paragraph>
      </div>

      {state === "unreachable" && (
        <ProxyUnreachableCallout onRefresh={refresh} refreshing={refreshing} />
      )}
      {state === "unavailable" && <ProxyNotAvailable />}

      {showTable && (
        <ClustersTable
          clusters={clusters}
          isLoading={state === "loading"}
          onRefresh={() => {
            refresh().then();
          }}
          headingTarget={portalTarget}
        />
      )}
    </PageContainer>
  );
}

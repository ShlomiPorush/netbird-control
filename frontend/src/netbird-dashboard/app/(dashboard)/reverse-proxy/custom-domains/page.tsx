// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import InlineLink from "@nb/components/InlineLink";
import Paragraph from "@nb/components/Paragraph";
import { usePortalElement } from "@nb/hooks/usePortalElement";
import { ExternalLinkIcon } from "lucide-react";
import PageContainer from "@nb/layouts/PageContainer";
import CustomDomainsTable from "@nb/modules/reverse-proxy/domain/CustomDomainsTable";
import {
  proxyPageState,
  ProxyNotAvailable,
  ProxyUnreachableCallout,
  useProxyStatusRefresh,
} from "@/components/proxy/ProxyPageStates";
import { useProxyDomains, useReverseProxyStatus } from "@/lib/queries";

const REVERSE_PROXY_CUSTOM_DOMAINS_DOCS_LINK =
  "https://docs.netbird.io/manage/reverse-proxy/custom-domains";

export default function ReverseProxyDomainsPage() {
  const status = useReverseProxyStatus();
  const state = proxyPageState(status);
  const domainsQ = useProxyDomains(state !== "unavailable");
  const { refresh, refreshing } = useProxyStatusRefresh(true);
  const { ref: headingRef, portalTarget } =
    usePortalElement<HTMLHeadingElement>();

  const domains = domainsQ.data ?? [];
  const loadError =
    domainsQ.isError && !domainsQ.data
      ? domainsQ.error?.message || "Couldn't read the domains from NetBird. Try again."
      : undefined;
  const unreachable =
    state === "unreachable" || (domainsQ.isError && !!domainsQ.data);

  return (
    <PageContainer>
      <div className={"p-default py-6"}>
        <h1 ref={headingRef}>Domains</h1>
        <Paragraph>
          Domain bases your reverse proxy services can use. Custom domains are
          added and validated in NetBird.{" "}
          <InlineLink
            href={REVERSE_PROXY_CUSTOM_DOMAINS_DOCS_LINK}
            target={"_blank"}
          >
            Learn more
            <ExternalLinkIcon size={12} />
          </InlineLink>
        </Paragraph>
      </div>

      {unreachable && (
        <ProxyUnreachableCallout onRefresh={refresh} refreshing={refreshing} />
      )}
      {state === "unavailable" ? (
        <ProxyNotAvailable />
      ) : (
        <CustomDomainsTable
          domains={domains}
          isLoading={state === "loading" || domainsQ.isPending}
          loadError={loadError}
          onRefresh={() => {
            refresh().then();
          }}
          headingTarget={portalTarget}
        />
      )}
    </PageContainer>
  );
}

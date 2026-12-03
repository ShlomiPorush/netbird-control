// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import { useState } from "react";
import { composeDomain, defaultBaseDomain } from "@/lib/proxyEditor";
import { useAppConfig } from "@/lib/queries";
import type { ProxyDomain } from "@/lib/types";

type UseReverseProxyDomainOptions = {
  domains: ProxyDomain[];
  domainsLoaded: boolean;
};

export function useReverseProxyDomain({
  domains,
  domainsLoaded,
}: UseReverseProxyDomainOptions) {
  const appConfigQ = useAppConfig();
  const [subdomain, setSubdomain] = useState("");
  const [baseDomain, setBaseDomain] = useState("");
  const settingsPending = appConfigQ.isPending;

  if (domainsLoaded && !settingsPending && !baseDomain) {
    const first = defaultBaseDomain(domains, appConfigQ.data?.proxyDefaultDomain);
    if (first) setBaseDomain(first);
  }

  const fullDomain = composeDomain({ sub: subdomain, base: baseDomain }, domains);
  const selectedDomain = domains.find((d) => d.domain === baseDomain);

  return {
    subdomain,
    setSubdomain,
    baseDomain,
    setBaseDomain,
    fullDomain,
    selectedDomain,
    settingsPending,
  };
}

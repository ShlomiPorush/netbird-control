// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import { useState } from "react";
import { composeDomain, defaultBaseDomain } from "@/lib/proxyEditor";
import type { ProxyDomain } from "@/lib/types";

type UseReverseProxyDomainOptions = {
  domains: ProxyDomain[];
  preferredDomain?: string;
};

export function useReverseProxyDomain({
  domains,
  preferredDomain,
}: UseReverseProxyDomainOptions) {
  const [subdomain, setSubdomain] = useState("");
  const [chosenBaseDomain, setBaseDomain] = useState("");

  const baseDomain =
    chosenBaseDomain || defaultBaseDomain(domains, preferredDomain);
  const fullDomain = composeDomain({ sub: subdomain, base: baseDomain }, domains);
  const selectedDomain = domains.find((d) => d.domain === baseDomain);

  return {
    subdomain,
    setSubdomain,
    baseDomain,
    setBaseDomain,
    fullDomain,
    selectedDomain,
  };
}

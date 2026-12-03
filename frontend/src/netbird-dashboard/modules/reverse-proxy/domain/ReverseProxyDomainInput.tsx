// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import HelpText from "@nb/components/HelpText";
import { Input } from "@nb/components/Input";
import { Label } from "@nb/components/Label";
import { Callout } from "@nb/components/Callout";
import { RefreshCw } from "lucide-react";
import { CustomDomainSelector } from "./CustomDomainSelector";
import type { ProxyCluster, ProxyDomain } from "@/lib/types";

type Props = {
  subdomain: string;
  onSubdomainChange: (value: string) => void;
  baseDomain: string;
  onBaseDomainChange: (value: string) => void;
  subdomainRequired?: boolean;
  domains: ProxyDomain[];
  clusters: ProxyCluster[];
  domainsLoading?: boolean;
  domainsError?: string;
  onRetryDomains?: () => void;
  autoFocus?: boolean;
};

export default function ReverseProxyDomainInput({
  subdomain,
  onSubdomainChange,
  baseDomain,
  onBaseDomainChange,
  subdomainRequired = false,
  domains,
  clusters,
  domainsLoading,
  domainsError,
  onRetryDomains,
  autoFocus = true,
}: Readonly<Props>) {
  return (
    <div>
      <Label>Domain</Label>
      <HelpText>
        {subdomainRequired
          ? "Enter a subdomain and select a domain for your service."
          : "Optionally enter a subdomain, or use the domain directly."}
      </HelpText>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-0 mt-2">
        <div className="flex-1 min-w-0">
          <Input
            autoFocus={autoFocus}
            data-testid="proxy-subdomain-input"
            value={subdomain}
            onChange={(e) => {
              onSubdomainChange(
                e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""),
              );
            }}
            placeholder={subdomainRequired ? "myapp" : "myapp (optional)"}
            className="sm:!rounded-r-none sm:!border-r-0"
          />
        </div>
        <div className="flex-1 min-w-0">
          <CustomDomainSelector
            value={baseDomain}
            onChange={onBaseDomainChange}
            domains={domains}
            clusters={clusters}
            isLoading={domainsLoading}
            className="sm:!rounded-l-none"
            data-testid="proxy-domain-selector"
          />
        </div>
      </div>

      {domainsError && (
        <Callout variant={"error"} className={"mt-3"}>
          <div className={"flex flex-wrap items-center gap-3"}>
            <span>{domainsError}</span>
            {onRetryDomains && (
              <Button variant={"secondary"} size={"xs"} onClick={onRetryDomains}>
                <RefreshCw size={12} />
                Retry
              </Button>
            )}
          </div>
        </Callout>
      )}
    </div>
  );
}

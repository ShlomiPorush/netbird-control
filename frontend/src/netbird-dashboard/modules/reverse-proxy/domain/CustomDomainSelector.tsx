// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import {
  SelectDropdown,
  SelectOption,
} from "@nb/components/select/SelectDropdown";
import { SmallBadge } from "@nb/components/ui/SmallBadge";
import { ArrowUpRight } from "lucide-react";
import { useMemo } from "react";
import TruncatedText from "@nb/components/ui/TruncatedText";
import type { ProxyCluster, ProxyDomain } from "@/lib/types";

interface DomainSelectorProps {
  value: string;
  onChange: (value: string) => void;
  domains: ProxyDomain[];
  clusters: ProxyCluster[];
  isLoading?: boolean;
  disabled?: boolean;
  className?: string;
  "data-testid"?: string;
}

export function CustomDomainSelector({
  value,
  onChange,
  domains,
  clusters,
  isLoading,
  disabled = false,
  className,
  "data-testid": dataTestId,
}: DomainSelectorProps) {
  const options: SelectOption[] = useMemo(() => {
    const opts: SelectOption[] = [];
    const isAccountCluster = (domain: ProxyDomain) =>
      clusters.some(
        (c) => c.address === (domain.cluster || domain.domain) && c.private,
      );

    domains
      .filter((d) => d.type === "free")
      .forEach((domain) => {
        opts.push({
          value: domain.domain,
          label: `.${domain.domain}`,
          renderItem: () => (
            <div className="flex items-center gap-2 w-full text-sm justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <TruncatedText text={`.${domain.domain}`} maxWidth={"260px"} />
              </div>
              {isAccountCluster(domain) ? (
                <SmallBadge text="Account" variant="sky" size="md" />
              ) : (
                <SmallBadge text="Free" variant="green" size="md" />
              )}
            </div>
          ),
        });
      });

    domains
      .filter((d) => d.validated && d.type === "custom")
      .forEach((domain) => {
        opts.push({
          value: domain.domain,
          label: `.${domain.domain}`,
          renderItem: () => (
            <div className="flex items-center gap-2 w-full text-sm justify-between">
              <TruncatedText text={`.${domain.domain}`} maxWidth={"260px"} />
              <SmallBadge text="Custom" variant="sky" size="md" />
            </div>
          ),
        });
      });

    opts.push({
      value: "add_custom",
      label: "Add Custom Domain",
      disabled: true,
      renderItem: () => (
        <div
          className="flex items-center justify-between gap-2 text-netbird text-sm w-full cursor-help"
          title="Custom domains are added in your NetBird dashboard under Reverse Proxy - Custom Domains. Once validated they appear here."
        >
          <div className={"flex items-center gap-2"}>
            <span>Add Custom Domain</span>
          </div>
          <ArrowUpRight size={16} />
        </div>
      ),
    });

    return opts;
  }, [domains, clusters]);

  return (
    <SelectDropdown
      value={value}
      onChange={(selected) => {
        if (selected !== "add_custom") onChange(selected);
      }}
      options={options}
      popoverWidth={380}
      showSearch={true}
      searchPlaceholder="Search domains..."
      disabled={disabled}
      isLoading={isLoading}
      placeholder="Select domain..."
      className={className}
      data-testid={dataTestId}
    />
  );
}

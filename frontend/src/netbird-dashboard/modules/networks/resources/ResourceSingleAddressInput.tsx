// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import HelpText from "@nb/components/HelpText";
import { Input } from "@nb/components/Input";
import { Label } from "@nb/components/Label";
import { validator } from "@nb/utils/helpers";
import { GlobeIcon, NetworkIcon, WorkflowIcon } from "lucide-react";
import * as React from "react";
import { useMemo } from "react";
import { isValidCidr } from "@/lib/cidr";

type Props = {
  value: string;
  onChange: (value: string) => void;
  checkFormat: boolean;
  error?: string;
  label?: string;
  className?: string;
  description?: React.ReactNode;
  placeholder?: string;
  autoFocus?: boolean;
};

const isIpOrCidr = (value: string) =>
  isValidCidr(value) || isValidCidr(`${value}/32`) || isValidCidr(`${value}/128`);

export function addressFormatError(raw: string): string {
  const value = raw.trim();
  if (value === "" || isIpOrCidr(value)) return "";
  const hasChars = /[a-z*]/i.test(value);
  if (hasChars && !value.includes("/")) {
    if (validator.isValidDomain(value) && !value.endsWith(".")) return "";
    return "Please enter a valid domain, e.g. service.internal, example.com, *.example.com or service";
  }
  return "Please enter a valid IP or CIDR, e.g., 10.0.0.21, 192.168.1.0/24, 2001:db8::1 or 2001:db8::/64";
}

export const ResourceSingleAddressInput = ({
  value,
  onChange,
  checkFormat,
  error,
  label = "Address",
  className = "",
  description = "Enter a single IP address, CIDR block or domain name",
  placeholder = "Address (IP, CIDR or Domain)",
  autoFocus,
}: Props) => {
  const hasChars = /[a-z*]/i.test(value) && !isIpOrCidr(value.trim());
  const isCIDRBlock = value.includes("/");

  const PrefixIcon = useMemo(() => {
    if (hasChars) return <GlobeIcon size={14} />;
    if (isCIDRBlock) return <NetworkIcon size={14} />;
    return <WorkflowIcon size={14} />;
  }, [isCIDRBlock, hasChars]);

  const shownError = (checkFormat && addressFormatError(value)) || error;

  return (
    <div className={className}>
      <Label>{label}</Label>
      <HelpText>{description}</HelpText>
      <Input
        autoFocus={autoFocus}
        data-testid="resource-address-input"
        customPrefix={PrefixIcon}
        error={shownError || undefined}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
};

// Modified by netbird-control on 2026-12-18. See NOTICE.md.
import Button from "@nb/components/Button";
import HelpText from "@nb/components/HelpText";
import InlineLink from "@nb/components/InlineLink";
import { Input } from "@nb/components/Input";
import { Label } from "@nb/components/Label";
import {
  Modal,
  ModalClose,
  ModalContent,
  ModalFooter,
  ModalTrigger,
} from "@nb/components/modal/Modal";
import ModalHeader from "@nb/components/modal/ModalHeader";
import Paragraph from "@nb/components/Paragraph";
import { SelectDropdown, SelectOption } from "@nb/components/select/SelectDropdown";
import Separator from "@nb/components/Separator";
import { validator } from "@nb/utils/helpers";
import { ClockIcon, ExternalLinkIcon, GlobeIcon } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import {
  DNS_RECORDS_DOCS_LINK,
  DNSRecord,
  DNSRecordType,
  DNSZone,
} from "@nb/interfaces/DNS";
import { isIPv6, isValidIp } from "@/lib/cidr";
import { recordHostname } from "@/lib/dnsRecords";
import { useSaveDnsRecord } from "@/lib/mutations";

const RECORD_TYPE_OPTIONS: SelectOption[] = [
  { value: "A", label: "A" },
  { value: "AAAA", label: "AAAA" },
  { value: "CNAME", label: "CNAME" },
];

const TTL_SECONDS = [60, 120, 300, 600, 900, 1800, 3600, 7200, 43200, 86400];

type Props = {
  children?: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  zone: DNSZone;
  record?: DNSRecord;
};

export default function DNSRecordModal({
  children,
  open,
  onOpenChange,
  zone,
  record,
}: Readonly<Props>) {
  return (
    <Modal open={open} onOpenChange={onOpenChange} key={open ? 1 : 0}>
      {children && <ModalTrigger asChild>{children}</ModalTrigger>}
      {open && (
        <DNSRecordModalContent
          onSuccess={() => onOpenChange(false)}
          onSuccessAdded={() => {
            setTimeout(() => {
              const row = document.querySelector<HTMLElement>(
                `[data-row-id="${zone.id}"]`,
              );
              if (row?.getAttribute("data-accordion") === "closed") {
                row?.click();
              }
              row?.scrollIntoView({ behavior: "smooth" });
            }, 200);
            onOpenChange(false);
          }}
          zone={zone}
          record={record}
        />
      )}
    </Modal>
  );
}

type ModalProps = {
  onSuccess?: () => void;
  onSuccessAdded?: () => void;
  zone: DNSZone;
  record?: DNSRecord;
};

export function DNSRecordModalContent({
  onSuccess,
  onSuccessAdded,
  zone,
  record,
}: Readonly<ModalProps>) {
  const save = useSaveDnsRecord();
  const [error, setError] = useState("");

  const [domain, setDomain] = useState(
    record?.name ? recordHostname(record.name, zone.domain) : "",
  );
  const [ttl, setTtl] = useState(record ? record.ttl.toString() : "300");
  const [type, setType] = useState<DNSRecordType>(record?.type ?? "A");
  const [recordValue, setRecordValue] = useState(record?.content ?? "");
  const value = recordValue.trim();

  const domainError = useMemo(() => {
    if (domain == "") return "";
    if (domain === "*") return "";
    const valid =
      !domain.includes("..") &&
      validator.isValidDomain(domain, {
        allowWildcard: true,
        allowOnlyTld: true,
        preventLeadingAndTrailingDots: true,
      });
    if (!valid) {
      return "Please enter a valid domain, e.g. example.com or intra.example.com";
    }
  }, [domain]);

  const ipv4Error = useMemo(() => {
    if (value === "" || type !== "A") return "";
    const valid = isValidIp(value) && !isIPv6(value);
    if (!valid) {
      return "Please enter a valid IPv4 address, e.g. 192.168.1.1";
    }
  }, [value, type]);

  const ipv6Error = useMemo(() => {
    if (value === "" || type !== "AAAA") return "";
    const valid = isIPv6(value);
    if (!valid) {
      return "Please enter a valid IPv6 address, e.g. 2001:0db8:85a3::8a2e:0370:7334";
    }
  }, [value, type]);

  const cnameError = useMemo(() => {
    if (value === "" || type !== "CNAME") return "";
    const valid = validator.isValidDomain(value, {
      allowWildcard: false,
      allowOnlyTld: false,
    });
    if (!valid) {
      return "Please enter a valid domain, e.g. example.com or server.example.com";
    }
  }, [value, type]);

  const ttlOptions = useMemo<SelectOption[]>(() => {
    const current = parseInt(ttl);
    const seconds = TTL_SECONDS.includes(current)
      ? TTL_SECONDS
      : [...TTL_SECONDS, current].sort((a, b) => a - b);
    return seconds.map((s) => ({
      value: s.toString(),
      label: getTTLLabel(s),
      icon: ClockIcon,
    }));
  }, [ttl]);

  const handleAddRecord = async () => {
    if (!zone.id) return;
    const name = domain !== "" ? `${domain}.${zone.domain}` : zone.domain;
    setError("");
    try {
      await save.mutateAsync({
        zoneId: zone.id,
        id: record?.id,
        payload: {
          name,
          type,
          content: value,
          ttl: parseInt(ttl),
        },
      });
      if (record) onSuccess?.();
      else onSuccessAdded?.();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const canUpdateOrCreate =
    !cnameError &&
    !ipv6Error &&
    !ipv4Error &&
    !domainError &&
    value !== "" &&
    !save.isPending;

  return (
    <ModalContent maxWidthClass={"max-w-xl"}>
      <ModalHeader
        title={record ? "Update DNS Record" : "Add DNS Record"}
        description={
          record
            ? `Update record of '${zone.domain}' zone`
            : `Add new record to the '${zone.domain}' zone`
        }
        icon={<GlobeIcon size={16} />}
      />
      <Separator />
      <div className={"px-8 py-6 flex flex-col gap-6"}>
        <div className={"flex items-center justify-between gap-10"}>
          <div>
            <Label>Record Type</Label>
            <HelpText className={"max-w-sm"}>
              Select the type of record you want to add
            </HelpText>
          </div>
          <div className={"min-w-[130px]"}>
            <SelectDropdown
              value={type}
              onChange={(v) => {
                setType(v as DNSRecordType);
                setRecordValue("");
              }}
              options={RECORD_TYPE_OPTIONS}
              placeholder={"Select type..."}
              data-testid={"dns-record-type-select"}
            />
          </div>
        </div>
        <div className={"w-full mb-3"}>
          <Label htmlFor={"dns-record-hostname"}>Hostname</Label>
          <HelpText>
            Enter a subdomain, wildcard or leave empty to use the primary
            domain.
          </HelpText>
          <div className={"flex w-full"}>
            <Input
              id={"dns-record-hostname"}
              autoFocus={true}
              placeholder={"E.g., dev, * or leave empty for primary domain"}
              errorTooltip={true}
              errorTooltipPosition={"bottom"}
              error={domainError}
              value={domain}
              className={"rounded-r-none"}
              maxWidthClass={"w-full"}
              onChange={(e) => setDomain(e.target.value)}
              data-testid="dns-record-hostname-input"
            />
            <div
              className={
                "bg-nb-gray-900 rounded-r-md border text-nb-gray-300 border-l-0 text-sm border-nb-gray-700 flex items-center justify-center whitespace-nowrap px-4 opacity-80"
              }
            >
              .{zone.domain}
            </div>
          </div>
        </div>

        <div className={"flex gap-4 items-start mb-3"}>
          {type === "A" && (
            <div className={"flex-1"}>
              <Label htmlFor={"dns-record-content"}>IPv4 Address</Label>
              <Input
                id={"dns-record-content"}
                className={"mt-1.5 font-mono text-[0.82rem]"}
                placeholder={"192.168.1.1"}
                errorTooltip={false}
                errorTooltipPosition={"top"}
                error={ipv4Error}
                value={recordValue}
                maxWidthClass={"w-full"}
                onChange={(e) => setRecordValue(e.target.value)}
                data-testid="dns-record-content-input"
              />
            </div>
          )}

          {type === "AAAA" && (
            <div className={"flex-1"}>
              <Label htmlFor={"dns-record-content"}>IPv6 Address</Label>
              <Input
                id={"dns-record-content"}
                className={"mt-1.5 font-mono text-[0.82rem]"}
                placeholder={"2001:0db8:85a3::8a2e:0370:7334"}
                errorTooltip={false}
                errorTooltipPosition={"top"}
                error={ipv6Error}
                value={recordValue}
                maxWidthClass={"w-full"}
                onChange={(e) => setRecordValue(e.target.value)}
                data-testid="dns-record-content-input"
              />
            </div>
          )}

          {type === "CNAME" && (
            <div className={"flex-1"}>
              <Label htmlFor={"dns-record-content"}>Target Domain</Label>
              <Input
                id={"dns-record-content"}
                className={"mt-1.5"}
                placeholder={"e.g., example.com or intra.example.com"}
                errorTooltip={false}
                errorTooltipPosition={"top"}
                error={cnameError}
                value={recordValue}
                maxWidthClass={"w-full"}
                onChange={(e) => setRecordValue(e.target.value)}
                data-testid="dns-record-content-input"
              />
            </div>
          )}

          <div className={"min-w-[200px]"}>
            <Label>TTL (Time to Live)</Label>
            <div className={"mt-2.5"}>
              <SelectDropdown
                value={ttl}
                onChange={setTtl}
                options={ttlOptions}
                placeholder={"Select TTL..."}
                data-testid={"dns-record-ttl-select"}
              />
            </div>
          </div>
        </div>
      </div>

      {error && (
        <p className={"px-8 pb-4 text-sm text-red-500"} role={"alert"}>
          {error}
        </p>
      )}
      <ModalFooter className={"items-center"}>
        <div className={"w-full"}>
          <Paragraph className={"text-sm mt-auto"}>
            Learn more about
            <InlineLink href={DNS_RECORDS_DOCS_LINK} target={"_blank"}>
              DNS Records
              <ExternalLinkIcon size={12} />
            </InlineLink>
          </Paragraph>
        </div>

        <div className={"flex gap-3 w-full justify-end"}>
          <>
            <ModalClose asChild={true}>
              <Button variant={"secondary"}>Cancel</Button>
            </ModalClose>
            <Button
              variant={"primary"}
              onClick={handleAddRecord}
              disabled={!canUpdateOrCreate}
              data-testid="submit-dns-record"
            >
              {record ? "Save Changes" : "Add Record"}
            </Button>
          </>
        </div>
      </ModalFooter>
    </ModalContent>
  );
}

export const getTTLLabel = (seconds: number): string => {
  if (seconds < 60) return `${seconds} Sec.`;
  if (seconds < 3600) {
    const minutes = seconds / 60;
    return minutes === 1 ? "1 Min." : `${minutes} Min.`;
  }
  if (seconds < 86400) {
    const hours = seconds / 3600;
    return hours === 1 ? "1 Hour" : `${hours} Hours`;
  }
  const days = seconds / 86400;
  return days === 1 ? "1 Day" : `${days} Days`;
};

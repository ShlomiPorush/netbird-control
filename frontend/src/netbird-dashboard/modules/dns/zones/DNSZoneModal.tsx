// Modified by netbird-control on 2026-12-18. See NOTICE.md.
import Button from "@nb/components/Button";
import FancyToggleSwitch from "@nb/components/FancyToggleSwitch";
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
import { PeerGroupSelector } from "@nb/components/PeerGroupSelector";
import Separator from "@nb/components/Separator";
import { validator } from "@nb/utils/helpers";
import { ExternalLinkIcon, Power, ScanSearch } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { DNS_ZONE_DOCS_LINK, DNSZone } from "@nb/interfaces/DNS";
import { Group } from "@nb/interfaces/Group";
import DNSZoneIcon from "@nb/assets/icons/DNSZoneIcon";
import { useGroupIdPicker } from "@/components/dns/groupPicker";
import { useSaveDnsZone } from "@/lib/mutations";

type Props = {
  children?: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: (zone: DNSZone) => void;
  onSuccessAdded?: (zone: DNSZone) => void;
  initialDistributionGroups?: Group[];
  zone?: DNSZone;
};

export default function DNSZoneModal({
  children,
  open,
  onOpenChange,
  onSuccess,
  onSuccessAdded,
  initialDistributionGroups,
  zone,
}: Readonly<Props>) {
  return (
    <Modal open={open} onOpenChange={onOpenChange} key={open ? 1 : 0}>
      {children && <ModalTrigger asChild>{children}</ModalTrigger>}
      {open && (
        <DNSZoneModalContent
          onSuccess={(z) => {
            onOpenChange(false);
            onSuccess?.(z);
          }}
          onSuccessAdded={(z) => {
            onOpenChange(false);
            onSuccessAdded?.(z);
          }}
          zone={zone}
          initialDistributionGroups={initialDistributionGroups}
        />
      )}
    </Modal>
  );
}

type ModalProps = {
  onSuccess?: (zone: DNSZone) => void;
  onSuccessAdded?: (zone: DNSZone) => void;
  initialDistributionGroups?: Group[];
  zone?: DNSZone;
};

export function DNSZoneModalContent({
  onSuccess,
  onSuccessAdded,
  zone,
  initialDistributionGroups,
}: Readonly<ModalProps>) {
  const save = useSaveDnsZone();
  const [error, setError] = useState("");
  const [domain, setDomain] = useState(zone?.domain ?? "");
  const [enabled, setEnabled] = useState<boolean>(zone?.enabled ?? true);
  const [searchDomainsEnabled, setSearchDomainsEnabled] = useState(
    zone?.enable_search_domain ?? false,
  );
  const [groupIds, setGroupIds] = useState<string[]>(
    initialDistributionGroups?.flatMap((g) => (g.id ? [g.id] : [])) ??
      zone?.distribution_groups ??
      [],
  );
  const groupPicker = useGroupIdPicker(groupIds, setGroupIds);

  const domainError = useMemo(() => {
    if (domain == "") return "";
    const valid =
      !domain.includes("..") &&
      validator.isValidDomain(domain, {
        allowWildcard: false,
        allowOnlyTld: true,
        preventLeadingAndTrailingDots: true,
      });
    if (!valid) {
      return "Please enter a valid domain, e.g. internal, company.internal or intra.example.com";
    }
  }, [domain]);

  const handleOnSubmit = async () => {
    setError("");
    try {
      const saved = await save.mutateAsync({
        id: zone?.id,
        payload: {
          domain,
          name: zone ? zone.name : domain,
          distribution_groups: groupIds,
          enabled,
          enable_search_domain: searchDomainsEnabled,
        },
      });
      if (zone) onSuccess?.(saved);
      else onSuccessAdded?.(saved);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const canUpdateOrCreate =
    !domainError && groupIds.length > 0 && domain !== "" && !save.isPending;

  return (
    <ModalContent maxWidthClass={"max-w-2xl"}>
      <ModalHeader
        icon={<DNSZoneIcon size={20} className={"fill-current"} />}
        title={zone ? "Update DNS Zone" : "Add DNS Zone"}
        description={
          "Use a zone to control domain name resolution for your network."
        }
        color={"netbird"}
      />

      <Separator />

      <div className={"px-8 pt-6 pb-7 flex-col flex gap-6"}>
        <div>
          <Label htmlFor={"dns-zone-domain"}>Domain</Label>
          <HelpText>
            Enter a domain for this zone (e.g., company.internal,
            intra.example.com)
          </HelpText>
          <Input
            id={"dns-zone-domain"}
            disabled={!!zone}
            readOnly={!!zone}
            placeholder={"e.g., company.internal"}
            errorTooltip={false}
            errorTooltipPosition={"top"}
            error={domainError}
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
            data-testid="dns-zone-domain-input"
          />
        </div>
        <div className={"mb-2"}>
          <Label>Distribution Groups</Label>
          <HelpText>
            Advertise this zone and its records to peers that belong to the
            following groups
          </HelpText>
          <PeerGroupSelector
            groups={groupPicker.groups}
            onChange={groupPicker.onChange}
            values={groupPicker.values}
            showResourceCounter={false}
            data-testid="dns-zone-groups-selector"
          />
        </div>

        <FancyToggleSwitch
          value={searchDomainsEnabled}
          onChange={setSearchDomainsEnabled}
          disabled={save.isPending}
          data-testid="dns-zone-search-domains"
          label={
            <>
              <ScanSearch size={15} />
              Enable Search Domains
            </>
          }
          helpText={
            "E.g., 'server.company.internal' will be accessible with 'server'"
          }
        />

        <FancyToggleSwitch
          value={enabled}
          onChange={setEnabled}
          disabled={save.isPending}
          data-testid="dns-zone-enabled"
          label={
            <>
              <Power size={15} />
              Enable DNS Zone
            </>
          }
          helpText={"Use this switch to enable or disable the dns zone."}
        />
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
            <InlineLink href={DNS_ZONE_DOCS_LINK} target={"_blank"}>
              DNS Zones
              <ExternalLinkIcon size={12} />
            </InlineLink>
          </Paragraph>
        </div>
        <div className={"flex gap-3 w-full justify-end"}>
          <ModalClose asChild={true}>
            <Button variant={"secondary"}>Cancel</Button>
          </ModalClose>
          <Button
            variant={"primary"}
            onClick={handleOnSubmit}
            disabled={!canUpdateOrCreate}
            data-testid="submit-dns-zone"
          >
            {zone ? "Save Changes" : "Add Zone"}
          </Button>
        </div>
      </ModalFooter>
    </ModalContent>
  );
}

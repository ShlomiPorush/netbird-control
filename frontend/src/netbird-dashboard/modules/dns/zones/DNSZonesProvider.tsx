// Modified by netbird-control on 2026-12-18. See NOTICE.md.
import { useIsMutating } from "@tanstack/react-query";
import { GlobeIcon } from "lucide-react";
import * as React from "react";
import { useState } from "react";
import { DNSRecord, DNSZone } from "@nb/interfaces/DNS";
import { Group } from "@nb/interfaces/Group";
import DNSRecordModal from "@nb/modules/dns/zones/DNSRecordModal";
import DNSZoneModal from "@nb/modules/dns/zones/DNSZoneModal";
import { useConfirm } from "@/contexts/ConfirmContext";
import {
  DNS_ZONE_WRITE_KEY,
  useDeleteDnsRecord,
  useDeleteDnsZone,
  useSaveDnsZone,
} from "@/lib/mutations";
import type { DnsZoneInput } from "@/lib/types";

type Props = {
  children?: React.ReactNode;
};

export const zoneInput = (
  zone: DNSZone,
  change: Partial<DnsZoneInput> = {},
): DnsZoneInput => ({
  name: zone.name,
  domain: zone.domain,
  enabled: zone.enabled,
  enable_search_domain: zone.enable_search_domain,
  distribution_groups: zone.distribution_groups ?? [],
  ...change,
});

const DNSZonesContext = React.createContext(
  {} as {
    busy: boolean;
    updateZone: (zone: DNSZone, change: Partial<DnsZoneInput>) => Promise<unknown>;
    changeZone: (
      zone: DNSZone,
      change: Partial<DnsZoneInput>,
      failTitle: string,
    ) => Promise<void>;
    deleteZone: (zone: DNSZone) => Promise<void>;
    openZoneModal: (zone?: DNSZone, initialDistributionGroups?: Group[]) => void;
    openRecordModal: (zone: DNSZone, record?: DNSRecord) => void;
    deleteRecord: (zone: DNSZone, record: DNSRecord) => Promise<void>;
  },
);

export const DNSZonesProvider = ({ children }: Props) => {
  const confirm = useConfirm();
  const saveZone = useSaveDnsZone();
  const removeZone = useDeleteDnsZone();
  const removeRecord = useDeleteDnsRecord();
  const busy = useIsMutating({ mutationKey: DNS_ZONE_WRITE_KEY }) > 0;
  const [dnsModal, setDnsModal] = useState(false);
  const [recordModal, setRecordModal] = useState(false);
  const [currentZone, setCurrentZone] = useState<DNSZone>();
  const [currentRecord, setCurrentRecord] = useState<DNSRecord>();
  const [initialDistributionGroups, setInitialDistributionGroups] =
    useState<Group[]>();

  const report = (title: string, e: unknown) =>
    confirm({ title, message: (e as Error).message, confirmText: "OK", danger: false });

  const updateZone = (zone: DNSZone, change: Partial<DnsZoneInput>) => {
    if (!zone.id) return Promise.reject(new Error("This zone has no ID."));
    return saveZone.mutateAsync({ id: zone.id, payload: zoneInput(zone, change) });
  };

  const changeZone = async (
    zone: DNSZone,
    change: Partial<DnsZoneInput>,
    failTitle: string,
  ) => {
    try {
      await updateZone(zone, change);
    } catch (e) {
      await report(failTitle, e);
    }
  };

  const deleteZone = async (zone: DNSZone) => {
    if (!zone.id) return;
    const choice = await confirm({
      title: `Delete Zone '${zone.domain}'?`,
      message:
        "Are you sure you want to delete this zone? This action cannot be undone.",
      confirmText: "Delete",
    });
    if (!choice) return;
    try {
      await removeZone.mutateAsync(zone.id);
    } catch (e) {
      await report("Delete Failed", e);
    }
  };

  const deleteRecord = async (zone: DNSZone, record: DNSRecord) => {
    if (!zone.id || !record.id) return;
    const choice = await confirm({
      title: `Delete Record '${record.name}'?`,
      message:
        "Are you sure you want to delete this record? This action cannot be undone.",
      confirmText: "Delete",
    });
    if (!choice) return;
    try {
      await removeRecord.mutateAsync({ zoneId: zone.id, id: record.id });
    } catch (e) {
      await report("Delete Failed", e);
    }
  };

  const openZoneModal = (zone?: DNSZone, distributionGroups?: Group[]) => {
    if (zone && busy) return;
    setCurrentZone(zone);
    setInitialDistributionGroups(distributionGroups);
    setDnsModal(true);
  };

  const openRecordModal = (zone: DNSZone, record?: DNSRecord) => {
    if (busy) return;
    setCurrentZone(zone);
    setCurrentRecord(record);
    setRecordModal(true);
  };

  const askForRecord = async (zone: DNSZone) => {
    if (!zone.id) return;
    const choice = await confirm({
      title: `Add a Record to '${zone.domain}'?`,
      message:
        "Add either an A, AAAA or a CNAME record to control domain name resolution for your network.",
      confirmText: "Add Record",
      danger: false,
      icon: <GlobeIcon size={18} />,
    });
    if (!choice) return;
    setCurrentZone(zone);
    setCurrentRecord(undefined);
    setRecordModal(true);
  };

  return (
    <DNSZonesContext.Provider
      value={{
        busy,
        updateZone,
        changeZone,
        deleteZone,
        openZoneModal,
        openRecordModal,
        deleteRecord,
      }}
    >
      {children}
      <DNSZoneModal
        open={dnsModal}
        onOpenChange={(open) => {
          setDnsModal(open);
          if (!open) {
            setCurrentZone(undefined);
            setInitialDistributionGroups(undefined);
          }
        }}
        onSuccessAdded={(z) => void askForRecord(z)}
        zone={currentZone}
        initialDistributionGroups={initialDistributionGroups}
      />
      {currentZone && (
        <DNSRecordModal
          open={recordModal}
          onOpenChange={(open) => {
            setRecordModal(open);
            if (!open) {
              setCurrentZone(undefined);
              setCurrentRecord(undefined);
            }
          }}
          zone={currentZone}
          record={currentRecord}
        />
      )}
    </DNSZonesContext.Provider>
  );
};

export const useDNSZones = () => React.useContext(DNSZonesContext);

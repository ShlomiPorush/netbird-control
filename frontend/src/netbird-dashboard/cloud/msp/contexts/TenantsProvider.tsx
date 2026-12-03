// Modified by netbird-control on 2026-12-03. See NOTICE.md.
import * as React from "react";
import { useCallback, useMemo, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { MSPDomainVerificationModal } from "@nb/cloud/msp/MSPDomainVerificationModal";
import { MSPSubscriptionModal } from "@nb/cloud/msp/MSPSubscriptionModal";
import { MSPTenantModal, type TenantModalTab } from "@nb/cloud/msp/MSPTenantModal";
import { SettingsSyncModal } from "@/components/tenants/SettingsSyncModal";
import { TenantApiAccessModal } from "@/components/tenants/TenantApiAccessModal";
import { useConfirm } from "@/contexts/ConfirmContext";
import { switchAccount } from "@/lib/api";
import { switchIdFor } from "@/lib/mspTenants";
import { useDeleteTenant, useVerifyTenantDomain } from "@/lib/mutations";
import { useMspBillingPlans, useMspSwitcher, useMspTenants } from "@/lib/queries";
import type { MspBillingPlan, MspTenant } from "@/lib/types";

type Props = {
  children: React.ReactNode;
};

type Verification = { tenant: MspTenant; challenge?: string; error?: string };

type TenantsContextValue = {
  tenants?: MspTenant[];
  plans?: MspBillingPlan[];
  currency: string;
  verifyingId: string | null;
  openCreateTenantModal: () => void;
  openEditTenantModal: (tenant: MspTenant, initialTab?: TenantModalTab) => void;
  openTokenModal: (tenant: MspTenant) => void;
  openSettingsSyncModal: (tenant: MspTenant) => void;
  verifyDomain: (tenant: MspTenant) => Promise<void>;
  manageTenant: (tenant: MspTenant) => void;
  deleteTenant: (tenant: MspTenant) => Promise<void>;
};

const TenantsContext = React.createContext<TenantsContextValue | undefined>(
  undefined,
);

export const TenantsProvider = ({ children }: Props) => {
  const { data: tenants } = useMspTenants();
  const switcher = useMspSwitcher().data;
  const catalog = useMspBillingPlans().data;
  const verify = useVerifyTenantDomain();
  const { mutateAsync: removeTenant } = useDeleteTenant();
  const confirm = useConfirm();

  const [editing, setEditing] = useState<{
    tenant: MspTenant | null;
    initialTab?: TenantModalTab;
  } | null>(null);
  const [verification, setVerification] = useState<Verification | null>(null);
  const [pickerFor, setPickerFor] = useState<MspTenant | null>(null);
  const [tokenFor, setTokenFor] = useState<MspTenant | null>(null);
  const [syncFor, setSyncFor] = useState<MspTenant | null>(null);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);

  const live = useCallback(
    (tenant: MspTenant) => tenants?.find((t) => t.id === tenant.id) ?? tenant,
    [tenants],
  );

  const openPicker = useCallback((tenant: MspTenant) => {
    setVerification(null);
    setEditing(null);
    setPickerFor(tenant);
  }, []);

  const { mutateAsync: verifyRequest } = verify;
  const verifyDomain = useCallback(
    async (tenant: MspTenant) => {
      setVerifyingId(tenant.id);
      try {
        const out = await verifyRequest(tenant.id);
        if (out.verified) openPicker(tenant);
        else setVerification({ tenant, challenge: out.dnsChallenge });
      } catch (e) {
        setVerification({ tenant, error: (e as Error).message });
      } finally {
        setVerifyingId(null);
      }
    },
    [verifyRequest, openPicker],
  );

  const deleteTenant = useCallback(
    async (tenant: MspTenant) => {
      const name = tenant.name || tenant.domain;
      const choice = await confirm({
        title: `Delete '${name}'?`,
        message:
          "Deleting this tenant will permanently remove all of its associated data, including its peers, users, groups and everything else. Please be aware that this action is irreversible and cannot be undone.",
        confirmText: "Delete",
      });
      if (!choice) return;
      try {
        await removeTenant(tenant.id);
      } catch (e) {
        await confirm({
          title: "Delete Failed",
          message: (e as Error).message,
          confirmText: "OK",
          danger: false,
          icon: <AlertTriangle size={18} />,
        });
      }
    },
    [confirm, removeTenant],
  );

  const contextData = useMemo<TenantsContextValue>(
    () => ({
      tenants,
      plans: catalog?.plans,
      currency: catalog?.currency || "usd",
      verifyingId,
      openCreateTenantModal: () => setEditing({ tenant: null }),
      openEditTenantModal: (tenant, initialTab) =>
        setEditing({ tenant, initialTab }),
      openTokenModal: setTokenFor,
      openSettingsSyncModal: setSyncFor,
      verifyDomain,
      manageTenant: (tenant) =>
        switchAccount({ id: switchIdFor(tenant, switcher || []) }),
      deleteTenant,
    }),
    [tenants, catalog, verifyingId, verifyDomain, switcher, deleteTenant],
  );

  return (
    <TenantsContext.Provider value={contextData}>
      {editing && (
        <MSPTenantModal
          tenant={editing.tenant ? live(editing.tenant) : null}
          initialTab={editing.initialTab}
          onClose={() => setEditing(null)}
          onCreatedWithChallenge={(tenant, challenge) => {
            setEditing(null);
            setVerification({ tenant, challenge });
          }}
        />
      )}

      {verification && (
        <MSPDomainVerificationModal
          tenant={verification.tenant}
          challenge={verification.challenge}
          error={verification.error}
          onVerified={() => openPicker(verification.tenant)}
          onCancel={() => setVerification(null)}
        />
      )}

      {pickerFor && (
        <MSPSubscriptionModal
          tenant={live(pickerFor)}
          onClose={() => setPickerFor(null)}
          onSetUpAccess={() => setTokenFor(pickerFor)}
        />
      )}

      {tokenFor && (
        <TenantApiAccessModal
          tenant={live(tokenFor)}
          onClose={() => setTokenFor(null)}
        />
      )}

      {syncFor && (
        <SettingsSyncModal
          tenant={live(syncFor)}
          onClose={() => setSyncFor(null)}
        />
      )}

      {children}
    </TenantsContext.Provider>
  );
};

export const useTenants = () => {
  const context = React.useContext(TenantsContext);
  if (context === undefined) {
    throw new Error("useTenants must be used within a TenantsProvider");
  }
  return context;
};

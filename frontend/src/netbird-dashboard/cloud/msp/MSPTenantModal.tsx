// Modified by netbird-control on 2026-12-03. See NOTICE.md.
import Button from "@nb/components/Button";
import Card from "@nb/components/Card";
import FancyToggleSwitch from "@nb/components/FancyToggleSwitch";
import HelpText from "@nb/components/HelpText";
import InlineLink from "@nb/components/InlineLink";
import { Input } from "@nb/components/Input";
import { Label } from "@nb/components/Label";
import { Modal, ModalContent, ModalFooter } from "@nb/components/modal/Modal";
import ModalHeader from "@nb/components/modal/ModalHeader";
import Paragraph from "@nb/components/Paragraph";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@nb/components/Tabs";
import { useHasChanges } from "@nb/hooks/useHasChanges";
import { cn } from "@nb/utils/helpers";
import {
  ExternalLinkIcon,
  GlobeIcon,
  LockIcon,
  PlusCircle,
  ShieldCheckIcon,
  Text,
  UserIcon,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useTenants } from "@nb/cloud/msp/contexts/TenantsProvider";
import { MSPTenantDocsLink } from "@nb/cloud/msp/MSPTenantDocsLink";
import { MSPTenantPermissionsTab } from "@nb/cloud/msp/MSPTenantPermissionsTab";
import {
  MSPTenantPlanTab,
  MSPTenantPlanTabTrigger,
} from "@nb/cloud/msp/MSPTenantPlanTab";
import { useEditorConfirm } from "@/components/proxy/EditorConfirm";
import {
  incompleteSetupSteps,
  isDomainVerified,
  isValidTenantDomain,
  normalizeTenantDomain,
  setupIncompleteMessage,
} from "@/lib/mspTenants";
import { useSaveTenant } from "@/lib/mutations";
import type { MspTenant, TenantGroup } from "@/lib/types";

export type TenantModalTab = "general" | "permissions" | "plan";

type Props = {
  tenant: MspTenant | null;
  initialTab?: TenantModalTab;
  onClose: () => void;
  onCreatedWithChallenge: (tenant: MspTenant, challenge: string) => void;
};

const ModalWidth: Record<TenantModalTab, string> = {
  general: "max-w-xl",
  permissions: "max-w-[660px]",
  plan: "max-w-3xl",
};

const SETUP_STEPS = [
  {
    key: "seed",
    label: "Sync Settings From Defaults",
    help: "Copy your default filter rules, blocklist, retention, and NetBird account settings.",
  },
  {
    key: "provision",
    label: "Create Managed Service User",
    help: "Provision a managed service user and API token for automated management.",
  },
  {
    key: "notifications",
    label: "Configure Account Notifications In NetBird",
    help: "Point NetBird's account notifications at this dashboard's receiver.",
  },
  {
    key: "events",
    label: "Configure Activity Events In NetBird",
    help: "Requires a NetBird Business plan (event streaming).",
  },
] as const;

type Setup = Record<(typeof SETUP_STEPS)[number]["key"], boolean>;

export const MSPTenantModal = ({
  tenant,
  initialTab,
  onClose,
  onCreatedWithChallenge,
}: Props) => {
  const { verifyDomain, verifyingId } = useTenants();
  const save = useSaveTenant();
  const { ask, dialog } = useEditorConfirm();

  const [tab, setTab] = useState<TenantModalTab>(initialTab || "general");
  const [name, setName] = useState(tenant?.name || "");
  const [domain, setDomain] = useState(tenant?.domain || "");
  const [tenantGroups, setTenantGroups] = useState<TenantGroup[]>(
    tenant?.groups || [],
  );
  const [setup, setSetup] = useState<Setup>({
    seed: true,
    provision: true,
    notifications: true,
    events: false,
  });
  const [error, setError] = useState("");

  const domainInputError = useMemo(() => {
    if (tenant || domain === "") return "";
    if (!isValidTenantDomain(domain)) {
      return "Please enter a valid domain, e.g. netbird.io";
    }
    return "";
  }, [domain, tenant]);

  const canContinue =
    name.trim() !== "" && (!!tenant || (domain !== "" && !domainInputError));
  const canSave = canContinue && tenantGroups.length > 0;
  const { hasChanges } = useHasChanges([name, tenantGroups]);
  const verified = !!tenant && isDomainVerified(tenant);
  const busy = save.isPending;

  const submit = async () => {
    if (!canSave) return;
    setError("");
    const groups = tenantGroups.map((g) => ({ id: g.id, role: g.role }));
    try {
      if (tenant) {
        await save.mutateAsync({
          id: tenant.id,
          payload: { name: name.trim(), groups },
        });
        onClose();
        return;
      }
      const cleanDomain = normalizeTenantDomain(domain);
      const out = await save.mutateAsync({
        payload: { name: name.trim(), domain: cleanDomain, groups, setup },
      });
      const failed = incompleteSetupSteps(out.setup);
      if (failed.length) {
        await ask(
          {
            title: "Tenant Created - Setup Incomplete",
            message: setupIncompleteMessage(failed),
          },
          "Got It",
          { notice: true },
        );
      }
      if (out.dnsChallenge) {
        onCreatedWithChallenge(
          {
            id: out.id || "",
            name: name.trim(),
            domain: cleanDomain,
            status: "pending",
            activatedAt: "",
            createdAt: "",
            groups: tenantGroups,
            usage: null,
          },
          out.dnsChallenge,
        );
        return;
      }
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <Modal open={true} onOpenChange={(next) => !next && !busy && onClose()}>
      <ModalContent
        maxWidthClass={cn(ModalWidth[tab])}
        data-testid={"tenant-modal"}
      >
        <ModalHeader
          icon={<UserIcon size={18} />}
          title={tenant ? `Update Tenant` : "Add Tenant"}
          description={
            tenant
              ? `${tenant.name} (${tenant.domain})`
              : "Add a new tenant account to your organization."
          }
          color={"netbird"}
        />
        <Tabs
          defaultValue={"general"}
          value={tab}
          onValueChange={(v) => setTab(v as TenantModalTab)}
        >
          <TabsList justify={"start"} className={"px-8"}>
            <TabsTrigger value={"general"}>
              <Text
                size={16}
                className={
                  "text-nb-gray-500 group-data-[state=active]/trigger:text-netbird transition-all"
                }
              />
              General
            </TabsTrigger>
            <TabsTrigger value={"permissions"} disabled={!canContinue}>
              <LockIcon
                size={16}
                className={
                  "text-nb-gray-500 group-data-[state=active]/trigger:text-netbird transition-all"
                }
              />
              Permissions
            </TabsTrigger>
            {tenant && <MSPTenantPlanTabTrigger tenant={tenant} />}
          </TabsList>
          <TabsContent value={"general"} className={"px-8 pb-8"}>
            <div className={"flex flex-col gap-6"}>
              <div>
                <Label>Name</Label>
                <HelpText>
                  Set an easily recognizable name for the tenant.
                </HelpText>
                <Input
                  autoFocus={true}
                  tabIndex={0}
                  value={name}
                  maxLength={80}
                  data-testid={"tenant-name"}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={"Acme Inc."}
                  className={"min-w-0 sm:min-w-[270px]"}
                />
              </div>
              <div>
                <Label>Domain</Label>
                {!tenant ? (
                  <HelpText>Enter the primary domain of the tenant.</HelpText>
                ) : (
                  <HelpText>Primary domain of the tenant.</HelpText>
                )}

                {tenant ? (
                  <Card
                    className={
                      "w-full justify-between flex flex-wrap gap-3 p-4 pl-5"
                    }
                  >
                    <div className={"flex flex-col min-w-0"}>
                      <span
                        className={
                          "text-sm text-nb-gray-100 mb-1 flex gap-2 items-center truncate"
                        }
                      >
                        {tenant.domain}
                      </span>
                      <span
                        className={
                          "text-xs flex items-center gap-1.5 text-nb-gray-300 font-medium"
                        }
                        data-testid={"tenant-domain-state"}
                      >
                        <span
                          className={cn(
                            "h-2 w-2 rounded-full",
                            verified ? "bg-green-400" : "bg-yellow-400",
                          )}
                        ></span>
                        {verified ? "Ownership Verified" : "Pending Verification"}
                      </span>
                    </div>
                    <div className={"flex gap-2 items-center"}>
                      {!verified && (
                        <Button
                          variant={"secondary"}
                          size={"xs"}
                          disabled={verifyingId === tenant.id}
                          onClick={() => verifyDomain(tenant)}
                        >
                          <ShieldCheckIcon size={14} />
                          Verify Domain
                        </Button>
                      )}
                    </div>
                  </Card>
                ) : (
                  <Input
                    customPrefix={<GlobeIcon size={16} />}
                    autoFocus={false}
                    tabIndex={0}
                    value={domain}
                    error={domainInputError}
                    data-testid={"tenant-domain"}
                    onChange={(e) => setDomain(e.target.value)}
                    placeholder={"acme.de"}
                    className={"w-full"}
                  />
                )}
              </div>
              {!tenant && (
                <div className={"flex flex-col gap-3"}>
                  <div>
                    <Label>Initial Setup</Label>
                    <HelpText>
                      Runs automatically right after the tenant is created.
                    </HelpText>
                  </div>
                  {SETUP_STEPS.map((step) => (
                    <FancyToggleSwitch
                      key={step.key}
                      value={setup[step.key]}
                      onChange={(v) =>
                        setSetup((s) => ({ ...s, [step.key]: v }))
                      }
                      label={step.label}
                      helpText={step.help}
                      data-testid={`tenant-setup-${step.key}`}
                    />
                  ))}
                </div>
              )}
            </div>
          </TabsContent>
          <TabsContent value={"permissions"} className={"px-8 pb-6"}>
            <MSPTenantPermissionsTab
              tenantGroups={tenantGroups}
              setTenantGroups={setTenantGroups}
            />
          </TabsContent>
          {tenant && <MSPTenantPlanTab tenant={tenant} />}
        </Tabs>
        {error && tab !== "plan" && (
          <p
            className={"px-8 pb-4 text-sm text-red-500"}
            data-testid={"tenant-modal-error"}
          >
            {error}
          </p>
        )}
        <ModalFooter className={"items-center flex-wrap gap-y-3"}>
          <div className={"w-full"}>
            <Paragraph className={"text-sm mt-auto"}>
              {tab === "plan" ? (
                <>
                  Learn more about
                  <InlineLink
                    href={"https://netbird.io/pricing"}
                    target={"_blank"}
                  >
                    Pricing & Plans
                    <ExternalLinkIcon size={12} />
                  </InlineLink>
                </>
              ) : (
                <MSPTenantDocsLink />
              )}
            </Paragraph>
          </div>
          <div className={"flex gap-3 w-full justify-end"}>
            {tab === "general" && !tenant && (
              <>
                <Button variant={"secondary"} onClick={onClose}>
                  Cancel
                </Button>
                <Button
                  variant={"primary"}
                  disabled={!canContinue}
                  onClick={() => setTab("permissions")}
                  data-testid={"tenant-continue"}
                >
                  Continue
                </Button>
              </>
            )}
            {tab === "permissions" && !tenant && (
              <>
                <Button
                  variant={"secondary"}
                  disabled={busy}
                  onClick={() => setTab("general")}
                >
                  Back
                </Button>
                <Button
                  variant={"primary"}
                  onClick={submit}
                  disabled={!canSave || busy}
                  data-testid={"tenant-submit"}
                >
                  <PlusCircle size={16} />
                  {busy ? "Adding…" : "Add Account"}
                </Button>
              </>
            )}
            {tenant && (
              <>
                <Button variant={"secondary"} disabled={busy} onClick={onClose}>
                  Cancel
                </Button>
                {tab !== "plan" && (
                  <Button
                    variant={"primary"}
                    disabled={!hasChanges || !canSave || busy}
                    onClick={submit}
                    data-testid={"tenant-submit"}
                  >
                    {busy ? "Saving…" : "Save Changes"}
                  </Button>
                )}
              </>
            )}
          </div>
        </ModalFooter>
        {dialog}
      </ModalContent>
    </Modal>
  );
};

// Modified by netbird-control on 2026-12-02. See NOTICE.md.
"use client";

import Button from "@nb/components/Button";
import { Callout } from "@nb/components/Callout";
import FancyToggleSwitch from "@nb/components/FancyToggleSwitch";
import HelpText from "@nb/components/HelpText";
import { Input } from "@nb/components/Input";
import { Label } from "@nb/components/Label";
import {
  Modal,
  ModalClose,
  ModalContent,
  ModalFooter,
} from "@nb/components/modal/Modal";
import ModalHeader from "@nb/components/modal/ModalHeader";
import Paragraph from "@nb/components/Paragraph";
import SettingCard from "@nb/components/SettingCard";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@nb/components/Tabs";
import {
  AlertTriangle,
  ArrowRight,
  Binary,
  CheckCircle2,
  CircleUser,
  FileCode2Icon,
  GlobeIcon,
  LockKeyhole,
  NetworkIcon,
  PlusCircle,
  Power,
  RectangleEllipsis,
  RefreshCw,
  Settings,
  ShieldCheckIcon,
  Users,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import ReverseProxyIcon from "@nb/assets/icons/ReverseProxyIcon";
import AuthHeaderModal from "@nb/modules/reverse-proxy/auth/AuthHeaderModal";
import AuthNetBirdOnlyModal from "@nb/modules/reverse-proxy/auth/AuthNetBirdOnlyModal";
import AuthPasswordModal from "@nb/modules/reverse-proxy/auth/AuthPasswordModal";
import AuthPinModal from "@nb/modules/reverse-proxy/auth/AuthPinModal";
import AuthSSOModal from "@nb/modules/reverse-proxy/auth/AuthSSOModal";
import { ReverseProxyAccessControlRules } from "@nb/modules/reverse-proxy/ReverseProxyAccessControlRules";
import ReverseProxyHTTPTargets from "@nb/modules/reverse-proxy/ReverseProxyHTTPTargets";
import ReverseProxyTargetModal from "@nb/modules/reverse-proxy/targets/ReverseProxyTargetModal";
import ReverseProxyDomainInput from "./domain/ReverseProxyDomainInput";
import { useReverseProxyDomain } from "./domain/useReverseProxyDomain";
import { useEditorConfirm } from "@/components/proxy/EditorConfirm";
import { useConfirm } from "@/contexts/ConfirmContext";
import type { ListState } from "@/components/proxy/ProxyTargetPicker";
import { useCreateProxyService, useUpdateProxyService } from "@/lib/mutations";
import {
  applySecretEdit,
  buildCreateInput,
  buildEditPatch,
  clusterForDomain,
  DOMAIN_RE,
  editBaseline,
  emptyProtection,
  isL4Mode,
  protectionConfirm,
  rulesHaveErrors,
  serviceClusters,
  takenPaths,
  targetDestination,
  targetLabel,
  type EditBaseline,
  type EditForm,
  type NamedGroup,
  type ProtectionState,
} from "@/lib/proxyEditor";
import { enabledChangeConfirm, toggleResultNotice } from "@/lib/proxyPages";
import {
  useNetworks,
  useProxyDomains,
  useProxyServiceDetail,
  useProxyTargetOptions,
} from "@/lib/queries";
import type { ProxyCluster, ProxyTargetOptions } from "@/lib/types";

export type ServiceTab = "targets" | "auth" | "access-control" | "settings";

const MODE_LABELS: Record<string, string> = {
  http: "HTTPS Service",
  tls: "TLS Passthrough",
  tcp: "TCP Service",
  udp: "UDP Service",
};

const GROUPS_FAILED =
  "Groups couldn't be loaded. Close and open this service again to change them.";

export type GroupsStatus = "ready" | "loading" | "failed";

export function useProxyEditorOptions() {
  const queryClient = useQueryClient();
  const targetOptionsQ = useProxyTargetOptions();
  const networksQ = useNetworks();

  useEffect(() => {
    const state = queryClient.getQueryState<ProxyTargetOptions>([
      "reverse-proxy-target-options",
    ]);
    const partial =
      !!state?.data &&
      (!state.data.peersLoaded ||
        !state.data.resourcesLoaded ||
        !state.data.groupsLoaded);
    if (state?.status === "error" || partial) {
      void targetOptionsQ.refetch({ cancelRefetch: false });
    }
  }, []);

  const options = targetOptionsQ.data;
  const optionsState: ListState = {
    loading: !options && targetOptionsQ.isFetching,
    failed: !options && targetOptionsQ.isError,
    retry: () => void targetOptionsQ.refetch(),
  };
  const groupsStatus: GroupsStatus = options?.groupsLoaded
    ? "ready"
    : targetOptionsQ.isFetching
      ? "loading"
      : "failed";
  const networks = networksQ.data || [];
  const networksState: ListState = {
    loading: networksQ.isLoading,
    failed: !networksQ.data && networksQ.isError,
    retry: () => void networksQ.refetch(),
  };
  return {
    options,
    optionsState,
    groups: options?.groups || [],
    groupsStatus,
    networks,
    networksState,
  };
}

type AuthModalKind = "netbird" | "sso" | "password" | "pin" | "headers";

export function ReverseProxyAuthSettings({
  protection,
  onChange,
  groups,
  groupsStatus,
}: {
  protection: ProtectionState;
  onChange: (next: ProtectionState) => void;
  groups: NamedGroup[];
  groupsStatus: GroupsStatus;
}) {
  const [authModal, setAuthModal] = useState<AuthModalKind | null>(null);
  const groupsReady = groupsStatus === "ready";
  const groupsDescription = (text: string) =>
    groupsStatus === "failed" ? (
      <span
        className={"text-amber-600 dark:text-yellow-400"}
        data-testid="groups-failed"
      >
        {GROUPS_FAILED}
      </span>
    ) : (
      text
    );
  const close = (open: boolean) => {
    if (!open) setAuthModal(null);
  };

  return (
    <>
      <SettingCard>
        <SettingCard.Item
          data-testid="auth-netbird-only-card"
          label={
            <>
              <NetworkIcon size={15} />
              NetBird-Only Access
            </>
          }
          description={groupsDescription(
            "Reachable only from connected peers in the selected NetBird groups.",
          )}
          enabled={protection.isPrivate}
          disabled={!groupsReady}
          onClick={() => setAuthModal("netbird")}
        />
        {!protection.isPrivate && (
          <>
            <SettingCard.Item
              data-testid="auth-sso-card"
              label={
                <>
                  <Users size={15} />
                  SSO (Single Sign-On)
                </>
              }
              description={groupsDescription(
                "Require users to authenticate via SSO to access this service.",
              )}
              enabled={protection.sso.enabled}
              disabled={!groupsReady}
              onClick={() => setAuthModal("sso")}
            />
            <SettingCard.Item
              data-testid="auth-password-card"
              label={
                <>
                  <RectangleEllipsis size={15} />
                  Password
                </>
              }
              description="Require a password to access this service."
              enabled={protection.password.enabled}
              onClick={() => setAuthModal("password")}
            />
            <SettingCard.Item
              data-testid="auth-pin-card"
              label={
                <>
                  <Binary size={15} />
                  PIN Code
                </>
              }
              description="Require a numeric PIN code to access this service."
              enabled={protection.pin.enabled}
              onClick={() => setAuthModal("pin")}
            />
            <SettingCard.Item
              data-testid="auth-header-card"
              label={
                <>
                  <FileCode2Icon size={15} />
                  HTTP Headers
                </>
              }
              description="Require specific HTTP headers to access this service."
              enabled={protection.headers.length > 0}
              onClick={() => setAuthModal("headers")}
            />
          </>
        )}
      </SettingCard>

      {authModal === "netbird" && (
        <AuthNetBirdOnlyModal
          open={true}
          onOpenChange={close}
          groups={groups}
          currentGroupIds={protection.accessGroups}
          isEnabled={protection.isPrivate}
          onSave={(ids) =>
            onChange({ ...protection, isPrivate: true, accessGroups: ids })
          }
          onRemove={() =>
            onChange({ ...protection, isPrivate: false, accessGroups: [] })
          }
        />
      )}
      {authModal === "sso" && (
        <AuthSSOModal
          open={true}
          onOpenChange={close}
          groups={groups}
          currentGroupIds={protection.sso.groups}
          isEnabled={protection.sso.enabled}
          onSave={(ids) =>
            onChange({ ...protection, sso: { enabled: true, groups: ids } })
          }
          onRemove={() =>
            onChange({ ...protection, sso: { enabled: false, groups: [] } })
          }
        />
      )}
      {authModal === "password" && (
        <AuthPasswordModal
          open={true}
          onOpenChange={close}
          isEnabled={protection.password.enabled}
          onSave={(value) =>
            onChange({
              ...protection,
              password: applySecretEdit(protection.password, {
                enabled: true,
                value,
              }),
            })
          }
          onRemove={() =>
            onChange({ ...protection, password: { enabled: false } })
          }
        />
      )}
      {authModal === "pin" && (
        <AuthPinModal
          open={true}
          onOpenChange={close}
          isEnabled={protection.pin.enabled}
          onSave={(value) =>
            onChange({
              ...protection,
              pin: applySecretEdit(protection.pin, { enabled: true, value }),
            })
          }
          onRemove={() => onChange({ ...protection, pin: { enabled: false } })}
        />
      )}
      {authModal === "headers" && (
        <AuthHeaderModal
          open={true}
          onOpenChange={close}
          currentHeaders={protection.headers}
          onSave={(headers) => onChange({ ...protection, headers })}
          onRemove={() => onChange({ ...protection, headers: [] })}
        />
      )}
    </>
  );
}

export function ReverseProxyAccessSettings({
  protection,
  onChange,
}: {
  protection: ProtectionState;
  onChange: (next: ProtectionState) => void;
}) {
  return (
    <div className={"flex-col flex gap-4"}>
      {protection.isPrivate && (
        <Callout
          variant="info"
          icon={
            <CircleUser size={14} className="shrink-0 relative top-[3px]" />
          }
        >
          This service is accessible via NetBird only. An allow rule for the
          NetBird network range is applied by default. Any rules you add here
          are layered on top.
        </Callout>
      )}
      <ReverseProxyAccessControlRules
        rules={protection.rules}
        onRulesChange={(rules) => onChange({ ...protection, rules })}
        crowdsec={protection.crowdsec}
        onCrowdsecChange={(crowdsec) => onChange({ ...protection, crowdsec })}
      />
    </div>
  );
}

export function ProxySuccessPanel({
  title,
  domain,
  hint,
}: {
  title: string;
  domain: string;
  hint: string;
}) {
  return (
    <div className={"px-8"} data-testid="proxy-success">
      <Callout
        variant={"success"}
        icon={<CheckCircle2 size={16} className={"shrink-0 relative top-[2px]"} />}
      >
        <div className={"font-medium"}>{title}</div>
        <a
          href={`https://${domain}`}
          target={"_blank"}
          rel={"noreferrer"}
          className={"text-netbird hover:underline break-all"}
        >
          {domain}
        </a>
        <div className={"mt-1 text-xs opacity-80"}>{hint}</div>
      </Callout>
    </div>
  );
}

export function ProxySaveError({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div className={"px-4 sm:px-8 pb-6"}>
      <Callout
        variant={"error"}
        icon={<AlertTriangle size={14} className={"shrink-0 relative top-[3px]"} />}
        data-testid={"proxy-save-error"}
      >
        {message}
      </Callout>
    </div>
  );
}

const emptyForm = (): EditForm => ({
  name: "",
  enabled: true,
  targets: [],
  protection: emptyProtection(),
  passHostHeader: false,
  rewriteRedirects: false,
});

type Props = {
  clusters: ProxyCluster[];
  serviceId?: string;
  initialTab?: ServiceTab;
  onClose: () => void;
};

export default function ReverseProxyModal({
  clusters,
  serviceId,
  initialTab,
  onClose,
}: Readonly<Props>) {
  const editing = !!serviceId;
  const detailQ = useProxyServiceDetail(serviceId);
  const domainsQ = useProxyDomains(!editing);
  const create = useCreateProxyService();
  const update = useUpdateProxyService();
  const { ask, dialog } = useEditorConfirm();
  const confirm = useConfirm();
  const editorOptions = useProxyEditorOptions();
  const { options, optionsState, groups, groupsStatus, networks, networksState } =
    editorOptions;

  const domains = domainsQ.data || [];
  const {
    subdomain,
    setSubdomain,
    baseDomain,
    setBaseDomain,
    fullDomain,
    selectedDomain,
    settingsPending,
  } = useReverseProxyDomain({
    domains,
    domainsLoaded: domainsQ.isSuccess,
  });

  const [baseline, setBaseline] = useState<EditBaseline | null>(null);
  const [form, setForm] = useState<EditForm>(emptyForm);
  const [tab, setTab] = useState<ServiceTab>(initialTab || "targets");
  const [targetModal, setTargetModal] = useState<{ index: number | null } | null>(
    null,
  );
  const [error, setError] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    if (baseline || !detailQ.isSuccess || !detailQ.isFetchedAfterMount) return;
    const seeded = editBaseline(detailQ.data);
    setBaseline(seeded);
    setForm({
      name: seeded.service.name,
      enabled: seeded.service.enabled,
      targets: seeded.targets.map((t) => ({ ...t })),
      protection: structuredClone(seeded.protection),
      passHostHeader: !!seeded.service.passHostHeader,
      rewriteRedirects: !!seeded.service.rewriteRedirects,
    });
  }, [baseline, detailQ.isSuccess, detailQ.isFetchedAfterMount, detailQ.data]);

  const busy = submitting || create.isPending || update.isPending;
  const service = baseline?.service;
  const isL4 = editing && isL4Mode(service?.mode);
  const activeTab: ServiceTab = isL4 && tab === "auth" ? "targets" : tab;
  const serviceDomain = editing ? service?.domain || "" : fullDomain;
  const serviceCluster = editing
    ? service?.cluster || ""
    : baseDomain
      ? clusterForDomain(domains, clusters, baseDomain)
      : "";
  const targetClusters = serviceClusters(clusters, serviceCluster);
  const protection = form.protection;
  const rulesInvalid = rulesHaveErrors(protection.rules);
  const domainValid = editing || DOMAIN_RE.test(serviceDomain);
  const canContinue =
    domainValid && (isL4 || form.targets.length > 0);
  const loadingDetail = editing && !baseline;
  const detailFailed = loadingDetail && detailQ.isError;

  const setProtection = (next: ProtectionState) =>
    setForm((f) => ({ ...f, protection: next }));

  const submit = async () => {
    if (submittingRef.current || busy) return;
    setError("");
    if (editing && !baseline) return;
    if (!canContinue) {
      setError("A valid domain and at least one target are required.");
      setTab("targets");
      return;
    }
    if (rulesInvalid) {
      setTab("access-control");
      return;
    }
    if (!isL4 && protection.isPrivate && !protection.accessGroups.length) {
      setError(
        "NetBird-Only is on but no access groups are set. Pick at least one group.",
      );
      setTab("auth");
      return;
    }
    if (
      !isL4 &&
      protection.isPrivate &&
      form.targets.some((t) => t.accessAction === "bypass")
    ) {
      setError(
        "Bypass Authentication isn't available on a NetBird-Only service. Set those targets back to Use Service Authentication, or turn NetBird-Only off.",
      );
      setTab("targets");
      return;
    }
    const edit = baseline ? buildEditPatch(baseline, form) : null;
    if (edit && !edit.changed) {
      onClose();
      return;
    }
    const cluster = editing ? "" : clusterForDomain(domains, clusters, baseDomain);
    if (!editing && !cluster) {
      setError("The selected domain has no serving cluster.");
      setTab("targets");
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const toggle =
        edit && service ? enabledChangeConfirm(service, edit.patch) : null;
      if (toggle && !(await ask(toggle, toggle.confirmText))) return;
      const question = protectionConfirm(protection, isL4 ? [] : form.targets);
      if (
        question &&
        !(await ask(question, editing ? "Save Changes" : "Add Service"))
      )
        return;
      if (edit && serviceId) {
        const result = await update.mutateAsync({
          id: serviceId,
          patch: edit.patch,
        });
        onClose();
        const leftover = toggleResultNotice(edit.patch, result);
        if (leftover)
          void confirm({ ...leftover, icon: <AlertTriangle size={18} /> });
      } else {
        const created = await create.mutateAsync(
          buildCreateInput({
            name: form.name,
            domain: serviceDomain,
            cluster,
            targets: form.targets,
            protection,
            passHostHeader: form.passHostHeader,
            rewriteRedirects: form.rewriteRedirects,
          }),
        );
        setDone(created.domain || serviceDomain);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const modalTitle = editing
    ? `Edit ${service ? MODE_LABELS[service.mode || "http"] || "Service" : "Service"}`
    : "Add HTTPS Service";
  const modalDescription = isL4
    ? "Forward traffic directly to your backend service."
    : "Expose services securely through NetBird's reverse proxy.";
  const tabLocked = !editing && !canContinue;
  const wizardNext: Record<ServiceTab, ServiceTab | null> = {
    targets: "auth",
    auth: "access-control",
    "access-control": "settings",
    settings: null,
  };
  const wizardPrev: Record<ServiceTab, ServiceTab | null> = {
    targets: null,
    auth: "targets",
    "access-control": "auth",
    settings: "access-control",
  };

  return (
    <Modal
      open={true}
      onOpenChange={(next) => {
        if (!next && !submittingRef.current && !busy) onClose();
      }}
    >
      <ModalContent maxWidthClass={"max-w-2xl"} data-testid="service-modal">
        <ModalHeader
          icon={<ReverseProxyIcon className={"fill-current"} size={18} />}
          title={modalTitle}
          description={modalDescription}
          color={"netbird"}
        />

        {done ? (
          <ProxySuccessPanel
            title={"Service Created"}
            domain={done}
            hint={"Certificate issuing may take a minute - watch the Status column."}
          />
        ) : loadingDetail ? (
          <div className={"px-8 pb-8"} data-testid="service-loading">
            {detailFailed ? (
              <Callout
                variant={"error"}
                icon={<AlertTriangle size={14} className={"shrink-0 relative top-[3px]"} />}
              >
                <div data-testid="service-load-error">
                  This service couldn&apos;t be loaded:{" "}
                  {(detailQ.error as Error)?.message || "Unknown error."}
                </div>
                <div className={"flex gap-2 mt-3"}>
                  <Button
                    variant={"secondary"}
                    size={"xs"}
                    onClick={() => void detailQ.refetch()}
                    data-testid="service-load-retry"
                  >
                    <RefreshCw size={12} />
                    Retry
                  </Button>
                </div>
              </Callout>
            ) : (
              <Paragraph className={"text-sm"}>Loading service...</Paragraph>
            )}
          </div>
        ) : (
          <fieldset disabled={busy} inert={busy} className={"contents"}>
            <Tabs value={activeTab} onValueChange={(v) => setTab(v as ServiceTab)}>
              <TabsList justify={"start"} className={"px-4 sm:px-8"}>
                <TabsTrigger value={"targets"} data-testid="proxy-tab-targets">
                  <ReverseProxyIcon size={14} />
                  Service
                </TabsTrigger>
                {!isL4 && (
                  <TabsTrigger
                    value={"auth"}
                    disabled={tabLocked}
                    data-testid="proxy-tab-auth"
                  >
                    <LockKeyhole size={14} />
                    Authentication
                  </TabsTrigger>
                )}
                <TabsTrigger
                  value={"access-control"}
                  disabled={tabLocked}
                  data-testid="proxy-tab-access-control"
                >
                  <ShieldCheckIcon size={14} />
                  Access Control
                </TabsTrigger>
                <TabsTrigger
                  value={"settings"}
                  disabled={tabLocked}
                  data-testid="proxy-tab-settings"
                >
                  <Settings size={14} />
                  Advanced Settings
                </TabsTrigger>
              </TabsList>

              <TabsContent value={"targets"} className={"pb-8"}>
                <div className={"px-4 sm:px-8 flex-col flex gap-6"}>
                  {editing ? (
                    <div>
                      <Label>Domain</Label>
                      <div className={"mt-2"}>
                        <Input
                          value={serviceDomain}
                          readOnly={true}
                          data-testid="service-domain"
                        />
                      </div>
                    </div>
                  ) : (
                    <ReverseProxyDomainInput
                      subdomain={subdomain}
                      onSubdomainChange={setSubdomain}
                      baseDomain={baseDomain}
                      onBaseDomainChange={setBaseDomain}
                      subdomainRequired={selectedDomain?.requireSubdomain === true}
                      domains={domains}
                      clusters={clusters}
                      domainsLoading={domainsQ.isLoading || settingsPending}
                      domainsError={
                        domainsQ.isError ? (domainsQ.error as Error).message : undefined
                      }
                      onRetryDomains={() => void domainsQ.refetch()}
                    />
                  )}

                  {!isL4 &&
                    protection.isPrivate &&
                    protection.accessGroups.length === 0 && (
                      <Paragraph className={"!text-amber-600 dark:!text-yellow-400 !text-xs !mt-0"}>
                        NetBird-only is on but no access groups are set. Open it
                        on the Authentication tab and pick at least one group.
                      </Paragraph>
                    )}

                  {isL4 ? (
                    <div data-testid="l4-targets">
                      <Label>Targets</Label>
                      <HelpText>
                        TCP, UDP and TLS targets are edited in the NetBird
                        dashboard.
                      </HelpText>
                      <div
                        className={
                          "mt-1 border border-nb-gray-900 bg-nb-gray-920/30 rounded-md divide-y divide-nb-gray-900"
                        }
                      >
                        {form.targets.map((t, i) => (
                          <div
                            key={i}
                            className={"flex items-center gap-3 px-4 py-2.5 min-w-0"}
                          >
                            <span
                              className={
                                "min-w-0 flex-1 truncate font-mono text-[0.76rem] text-nb-gray-200"
                              }
                            >
                              {targetDestination(t, options)}
                            </span>
                            <span className={"text-xs text-nb-gray-400 truncate max-w-[40%]"}>
                              {targetLabel(t, options)}
                            </span>
                          </div>
                        ))}
                        {service?.listenPort ? (
                          <div className={"px-4 py-2.5 text-xs text-nb-gray-400"}>
                            Listen Port {service.listenPort}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ) : (
                    <ReverseProxyHTTPTargets
                      targets={form.targets}
                      destination={(t) => targetDestination(t, options)}
                      onEditTarget={(index) => setTargetModal({ index })}
                      onRemoveTarget={(index) =>
                        setForm((f) => ({
                          ...f,
                          targets: f.targets.filter((_, i) => i !== index),
                        }))
                      }
                      onToggleTargetEnabled={(index) =>
                        setForm((f) => ({
                          ...f,
                          targets: f.targets.map((t, i) =>
                            i === index ? { ...t, enabled: !t.enabled } : t,
                          ),
                        }))
                      }
                      onAddTarget={() => setTargetModal({ index: null })}
                    />
                  )}
                </div>
              </TabsContent>

              {!isL4 && (
                <TabsContent value={"auth"} className={"pb-8"}>
                  <div className={"px-4 sm:px-8 flex-col flex gap-4"}>
                    <ReverseProxyAuthSettings
                      protection={protection}
                      onChange={setProtection}
                      groups={groups}
                      groupsStatus={groupsStatus}
                    />
                  </div>
                </TabsContent>
              )}

              <TabsContent value={"access-control"} className={"pb-8"}>
                <div className={"px-4 sm:px-8"}>
                  <ReverseProxyAccessSettings
                    protection={protection}
                    onChange={setProtection}
                  />
                </div>
              </TabsContent>

              <TabsContent value={"settings"} className={"pb-8"}>
                <div className={"px-4 sm:px-8 flex flex-col gap-4"}>
                  <div>
                    <Label>Service Name (Optional)</Label>
                    <div className={"mt-2"}>
                      <Input
                        value={form.name}
                        onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                        placeholder={"Defaults to the domain"}
                        maxLength={80}
                        data-testid="service-name-input"
                      />
                    </div>
                  </div>
                  {!isL4 && (
                    <>
                      <FancyToggleSwitch
                        value={form.passHostHeader}
                        onChange={(v) => setForm((f) => ({ ...f, passHostHeader: v }))}
                        data-testid="toggle-pass-host-header"
                        label={
                          <>
                            <GlobeIcon size={15} />
                            Pass Host Header
                          </>
                        }
                        helpText="Forward the original Host header to the backend instead of rewriting it to the target address."
                      />
                      <FancyToggleSwitch
                        value={form.rewriteRedirects}
                        onChange={(v) => setForm((f) => ({ ...f, rewriteRedirects: v }))}
                        data-testid="toggle-rewrite-redirects"
                        label={
                          <>
                            <ArrowRight size={15} />
                            Rewrite Redirects
                          </>
                        }
                        helpText="Rewrite Location headers in backend responses to use the public domain instead of the internal backend address."
                      />
                    </>
                  )}
                  {editing && (
                    <FancyToggleSwitch
                      value={form.enabled}
                      onChange={(v) => setForm((f) => ({ ...f, enabled: v }))}
                      data-testid="toggle-service-enabled"
                      label={
                        <>
                          <Power size={15} />
                          Service Enabled
                        </>
                      }
                      helpText="A disabled service stops serving requests but keeps its configuration."
                    />
                  )}
                </div>
              </TabsContent>
            </Tabs>
          </fieldset>
        )}

        <ProxySaveError message={done ? "" : error} />

        <ModalFooter className={"items-center"}>
          <div className={"flex gap-3 w-full justify-end"}>
            {done ? (
              <ModalClose asChild>
                <Button variant={"secondary"} data-testid="proxy-close">
                  Close
                </Button>
              </ModalClose>
            ) : editing ? (
              <>
                <ModalClose asChild>
                  <Button variant={"secondary"} disabled={busy}>
                    {detailFailed ? "Close" : "Cancel"}
                  </Button>
                </ModalClose>
                <Button
                  variant={"primary"}
                  data-testid="proxy-save"
                  disabled={!baseline || busy || rulesInvalid}
                  onClick={() => void submit()}
                >
                  {busy ? "Saving..." : "Save Changes"}
                </Button>
              </>
            ) : (
              <>
                {wizardPrev[activeTab] ? (
                  <Button
                    variant={"secondary"}
                    disabled={busy}
                    onClick={() => setTab(wizardPrev[activeTab]!)}
                  >
                    Back
                  </Button>
                ) : (
                  <ModalClose asChild>
                    <Button variant={"secondary"}>Cancel</Button>
                  </ModalClose>
                )}
                {wizardNext[activeTab] ? (
                  <Button
                    variant={"primary"}
                    data-testid="proxy-continue"
                    disabled={
                      !canContinue ||
                      (activeTab === "access-control" && rulesInvalid)
                    }
                    onClick={() => setTab(wizardNext[activeTab]!)}
                  >
                    Continue
                  </Button>
                ) : (
                  <Button
                    variant={"primary"}
                    data-testid="submit-service"
                    disabled={busy || rulesInvalid}
                    onClick={() => void submit()}
                  >
                    <PlusCircle size={16} />
                    {busy ? "Adding..." : "Add Service"}
                  </Button>
                )}
              </>
            )}
          </div>
        </ModalFooter>
      </ModalContent>

      {targetModal && (
        <ReverseProxyTargetModal
          onClose={() => setTargetModal(null)}
          onSave={(draft) =>
            setForm((f) => ({
              ...f,
              targets:
                targetModal.index != null
                  ? f.targets.map((t, i) => (i === targetModal.index ? draft : t))
                  : [...f.targets, draft],
            }))
          }
          existing={
            targetModal.index != null ? form.targets[targetModal.index] : null
          }
          serviceDomain={serviceDomain}
          clusters={targetClusters}
          taken={takenPaths(form.targets, targetModal.index)}
          isPrivate={protection.isPrivate}
          options={options}
          optionsState={optionsState}
          networks={networks}
          networksState={networksState}
        />
      )}

      {dialog}
    </Modal>
  );
}

// Modified by netbird-control on 2026-12-04. See NOTICE.md.
import { useEffect, useState, type ComponentType } from "react";
import { useSearchParams } from "react-router-dom";
import * as Tabs from "@radix-ui/react-tabs";
import {
  Archive, Building2, Cable, Cog, Database, KeyRound, Lock, Mail, MonitorPlay, Send, Settings as SettingsGear, Shield,
  SlidersHorizontal, UserCheck, Webhook as WebhookIcon, type LucideIcon,
} from "lucide-react";
import Breadcrumbs from "@nb/components/Breadcrumbs";
import { VerticalTabs } from "@nb/components/VerticalTabs";
import { getTenantMode } from "@/lib/api";
import { useMspStatus } from "@/lib/queries";
import {
  acceptedSection, activeSection, defaultSection, SETTINGS_SECTIONS, visibleSections, type SettingsSection,
} from "@/lib/settingsView";
import { ApiKeys } from "@/components/settings/ApiKeys";
import { Approvals } from "@/components/settings/Approvals";
import { BackupRestore } from "@/components/settings/BackupRestore";
import { General } from "@/components/settings/General";
import { NetbirdApi } from "@/components/settings/NetbirdApi";
import { NetbirdSettings } from "@/components/settings/NetbirdSettings";
import { Permissions } from "@/components/settings/Permissions";
import { RemoteAccessSettings } from "@/components/settings/RemoteAccess";
import { Retention } from "@/components/settings/Retention";
import { Security } from "@/components/settings/Security";
import { Smtp } from "@/components/settings/Smtp";
import { Telegram } from "@/components/settings/Telegram";
import { TenantDefaults } from "@/components/settings/TenantDefaults";
import { Webhook } from "@/components/settings/Webhook";

const ICONS: Record<SettingsSection, LucideIcon> = {
  general: SlidersHorizontal,
  netbird: Cable,
  "netbird-settings": Cog,
  webhook: WebhookIcon,
  telegram: Send,
  smtp: Mail,
  approver: UserCheck,
  permissions: Lock,
  "remote-access": MonitorPlay,
  "api-keys": KeyRound,
  security: Shield,
  retention: Database,
  "tenant-defaults": Building2,
  backup: Archive,
};

const SECTIONS: Record<SettingsSection, ComponentType> = {
  general: General,
  netbird: NetbirdApi,
  "netbird-settings": NetbirdSettings,
  webhook: Webhook,
  telegram: Telegram,
  smtp: Smtp,
  approver: Approvals,
  permissions: Permissions,
  "remote-access": RemoteAccessSettings,
  "api-keys": ApiKeys,
  security: Security,
  retention: Retention,
  "tenant-defaults": TenantDefaults,
  backup: BackupRestore,
};

const LEGACY_SECTIONS = new Set<SettingsSection>(["remote-access", "api-keys", "backup"]);

export default function SettingsPage() {
  const [params, setParams] = useSearchParams();
  const inTenantMode = !!getTenantMode();
  const isMsp = useMspStatus(!inTenantMode).data?.available === true;
  const tab = params.get("tab");
  const [requested, setRequested] = useState<SettingsSection>(
    () => acceptedSection(tab, inTenantMode) ?? defaultSection(inTenantMode),
  );
  useEffect(() => {
    const next = acceptedSection(tab, inTenantMode);
    if (next) setRequested(next);
  }, [tab, inTenantMode]);

  const visible = new Set(visibleSections(inTenantMode, isMsp));
  const active = activeSection(requested, inTenantMode, isMsp);

  const select = (value: string) => {
    const next = acceptedSection(value, inTenantMode);
    if (!next) return;
    setRequested(next);
    const search = new URLSearchParams(params);
    search.set("tab", next);
    setParams(search, { replace: true });
  };

  const shown = SETTINGS_SECTIONS.filter((s) => visible.has(s.key));

  return (
    <VerticalTabs value={active} onChange={select}>
      <VerticalTabs.List>
        {shown.map((s) => {
          const Icon = ICONS[s.key];
          return (
            <VerticalTabs.Trigger key={s.key} value={s.key} data-testid={`settings-tab-${s.key}`}>
              <Icon size={14} />
              {s.label}
            </VerticalTabs.Trigger>
          );
        })}
      </VerticalTabs.List>
      {shown.map((s) => {
        const Icon = ICONS[s.key];
        const Section = SECTIONS[s.key];
        return (
          <Tabs.Content key={s.key} value={s.key} className="w-full min-w-0 outline-none">
            <div className="p-default py-6">
              <Breadcrumbs>
                <Breadcrumbs.Item label="Settings" icon={<SettingsGear size={13} />} />
                <Breadcrumbs.Item label={s.label} icon={<Icon size={13} />} active />
              </Breadcrumbs>
              <h1 className="mb-2">{s.label}</h1>
              {LEGACY_SECTIONS.has(s.key) ? (
                <div className="nb-legacy">
                  <Section />
                </div>
              ) : (
                <Section />
              )}
            </div>
          </Tabs.Content>
        );
      })}
    </VerticalTabs>
  );
}

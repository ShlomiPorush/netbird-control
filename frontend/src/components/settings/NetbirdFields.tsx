import { useState, type ReactNode } from 'react';
import { Shield, FolderGit2, Lock, Network, MonitorSmartphone, AlertTriangle, X, type LucideIcon } from 'lucide-react';
import { Callout } from '@nb/components/Callout';
import { Input } from '@nb/components/Input';
import { SelectDropdown } from '@nb/components/select/SelectDropdown';
import { FormField } from '@/components/access/AccessFormParts';
import { cn } from '@/lib/cn';
import {
  addTag, autoUpdateFromVersion, autoUpdateState, DAY_SECONDS, durationParts, HOUR_SECONDS, hostnameCollisionOption,
  hostnameCollisionValue, jwtClaim, mfaPatch, sessionExpiryPatch, trafficEventsPatch,
} from '@/lib/settingsView';
import type { NetbirdNbSettings } from '@/lib/types';
import { SettingsPanel, SubPanel, ToggleRow } from './SettingsParts';

export function Toggle({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn('relative h-5 w-9 rounded-full transition-colors shrink-0',
        checked ? 'bg-netbird' : 'bg-nb-gray-300 dark:bg-nb-gray-700',
        disabled && 'opacity-50 cursor-not-allowed')}
    >
      <span className={cn('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-all', checked ? 'left-[18px]' : 'left-0.5')} />
    </button>
  );
}

export function SettingRow({ title, help, checked, onChange, disabled, children }: {
  title: ReactNode; help?: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; children?: ReactNode;
}) {
  return (
    <div className={cn('py-3.5 first:pt-0 last:pb-0', disabled && 'opacity-50')}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-sm font-medium text-nb-gray-700 dark:text-nb-gray-200">{title}</div>
          {help && <p className="text-[0.72rem] text-nb-gray-500 mt-0.5">{help}</p>}
        </div>
        <div className="pt-0.5"><Toggle checked={checked} onChange={onChange} disabled={disabled} /></div>
      </div>
      {children && <div className="mt-3">{children}</div>}
    </div>
  );
}

export function TagInput({ values, onChange, disabled, placeholder }: {
  values: string[]; onChange: (v: string[]) => void; disabled?: boolean; placeholder?: string;
}) {
  const [draft, setDraft] = useState('');
  const add = () => {
    onChange(addTag(values, draft));
    setDraft('');
  };
  return (
    <div className="flex flex-col gap-2">
      {values.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {values.map((g) => (
            <button type="button" key={g} disabled={disabled}
              onClick={() => onChange(values.filter((x) => x !== g))}
              className="inline-flex items-center gap-1.5 rounded-md border border-nb-gray-800/50 bg-nb-gray-900 px-2.5 py-1 text-[0.75rem] text-nb-gray-300 transition-colors hover:text-nb-gray-100">
              {g}<X size={12} className="shrink-0" />
            </button>
          ))}
        </div>
      )}
      <Input value={draft} disabled={disabled} placeholder={placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
        onBlur={add} />
    </div>
  );
}

export function CategoryHeader({ icon: Icon, title, description }: { icon: LucideIcon; title: string; description: string }) {
  return (
    <div className="flex items-start gap-3">
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-nb-gray-900 text-nb-gray-300">
        <Icon size={16} />
      </div>
      <div className="min-w-0">
        <h2 className="text-sm font-semibold text-nb-gray-100">{title}</h2>
        <p className="text-[0.8rem] text-nb-gray-400 mt-0.5">{description}</p>
      </div>
    </div>
  );
}

const UNIT_OPTIONS = [
  { value: String(DAY_SECONDS), label: 'Days' },
  { value: String(HOUR_SECONDS), label: 'Hours' },
];

export function DurationPicker({ seconds, onChange, disabled }: { seconds: number; onChange: (s: number) => void; disabled?: boolean }) {
  const { value, unit } = durationParts(seconds);
  return (
    <div className="flex items-center gap-2">
      <div className="w-24">
        <Input type="number" min={1} value={value || ''} disabled={disabled}
          onChange={(e) => onChange((parseInt(e.target.value, 10) || 0) * unit)} />
      </div>
      <div className="w-32">
        <SelectDropdown value={String(unit)} disabled={disabled} showSearch options={UNIT_OPTIONS}
          onChange={(v) => onChange((value || 1) * parseInt(v, 10))} />
      </div>
    </div>
  );
}

export const CARD = 'p-4 flex flex-col gap-4';
export const ROWS = 'divide-y divide-nb-gray-900 border-t border-nb-gray-900 pt-1';

const DIVIDER = 'border-t border-nb-gray-900 pt-4 flex flex-col gap-4';

const AUTO_UPDATE_OPTIONS = [
  { value: 'disabled', label: 'Disabled' },
  { value: 'latest', label: 'Latest Version' },
  { value: 'custom', label: 'Custom Version' },
];

const HOSTNAME_OPTIONS = [
  { value: 'unmanaged', label: 'Keep Tenant Setting' },
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
];

function Warning({ children }: { children: ReactNode }) {
  return (
    <Callout variant="warning" icon={<AlertTriangle size={14} className="shrink-0 relative top-[3px]" />}>
      {children}
    </Callout>
  );
}

type NbFields = NetbirdNbSettings & { ipv6_disable?: boolean };

export function NetbirdCategoryCards({ nb, setNb, off, mfaSupported, variant }: {
  nb: NbFields;
  setNb: (patch: Partial<NbFields>) => void;
  off?: boolean;
  mfaSupported?: boolean;
  variant: 'defaults' | 'live';
}) {
  const isDefaults = variant === 'defaults';
  const update = autoUpdateState(nb.auto_update_version);

  return (
    <>
      <SettingsPanel className={CARD}>
        <CategoryHeader icon={Shield} title="Authentication"
          description={isDefaults ? 'Sign-in and session policy defaults for every new tenant.' : "This account's sign-in and session policy."} />
        <div className={ROWS}>
          <ToggleRow title="Peer Approval"
            help="Require peers to be approved by an administrator."
            checked={nb.peer_approval_enabled} disabled={off} onChange={(v) => setNb({ peer_approval_enabled: v })} />
          <ToggleRow title="User Approval Required"
            help="Require manual approval for new users joining via domain matching. Users will be blocked until approved."
            checked={nb.user_approval_required} disabled={off} onChange={(v) => setNb({ user_approval_required: v })} />
          <ToggleRow title="Multi-Factor Authentication (MFA)"
            help={mfaSupported === false
              ? 'Not available through the configured NetBird API - the cloud MFA service is not served by this API base.'
              : 'Enable NetBird MFA if not configured in your IdP. This setting is global and applies to all users.'}
            checked={nb.mfa_enabled} disabled={off || mfaSupported === false}
            onChange={(v) => setNb(mfaPatch(v))}>
            {nb.mfa_enabled && (
              <SubPanel disabled={off}>
                <ToggleRow title="Remember Browser for MFA"
                  help="When enabled, users will have the option to remember their browser for 30 days. MFA will not be required for that browser during this period."
                  checked={nb.mfa_remember_browser} disabled={off} onChange={(v) => setNb({ mfa_remember_browser: v })} />
              </SubPanel>
            )}
          </ToggleRow>
          <ToggleRow title="Peer Session Expiration"
            help="Request periodic re-authentication of peers registered with SSO."
            checked={nb.peer_login_expiration_enabled} disabled={off}
            onChange={(v) => setNb(sessionExpiryPatch(v))}>
            {nb.peer_login_expiration_enabled && (
              <SubPanel disabled={off}>
                <FormField label="Session Expiration"
                  help="Time after which every peer added with SSO login will require re-authentication.">
                  <DurationPicker seconds={nb.peer_login_expiration} disabled={off}
                    onChange={(s) => setNb({ peer_login_expiration: s })} />
                </FormField>
                <div className="border-t border-nb-gray-900 pt-1">
                  <ToggleRow title="Require Login After Disconnect"
                    help="Enable to require authentication after users disconnect from management for 10 minutes."
                    checked={nb.peer_inactivity_expiration_enabled} disabled={off}
                    onChange={(v) => setNb({ peer_inactivity_expiration_enabled: v })} />
                </div>
              </SubPanel>
            )}
          </ToggleRow>
        </div>
      </SettingsPanel>

      <SettingsPanel className={CARD}>
        <CategoryHeader icon={FolderGit2} title="Groups"
          description={isDefaults ? 'Group propagation and JWT sync defaults for new tenants.' : "This account's group propagation and JWT sync."} />
        <div className={ROWS}>
          <ToggleRow title="Enable User Group Propagation"
            help="Allow group propagation from a user's auto-groups to peers, sharing membership information."
            checked={nb.groups_propagation_enabled} disabled={off} onChange={(v) => setNb({ groups_propagation_enabled: v })} />
          <ToggleRow title="Enable JWT Group Sync"
            help="Extract and sync groups from JWT claims with a user's auto-groups, auto-creating groups from tokens."
            checked={nb.jwt_groups_enabled} disabled={off} onChange={(v) => setNb({ jwt_groups_enabled: v })}>
            {nb.jwt_groups_enabled && (
              <SubPanel disabled={off}>
                <FormField label="JWT Claim"
                  help="Specify the JWT claim for extracting group names, e.g., roles or groups, to add to account groups (this claim should contain a list of group names).">
                  <Input value={nb.jwt_groups_claim_name} disabled={off}
                    placeholder="e.g., roles"
                    onKeyDown={(e) => { if (e.key === ' ') e.preventDefault(); }}
                    onChange={(e) => setNb({ jwt_groups_claim_name: jwtClaim(e.target.value) })} />
                </FormField>
                <FormField label="JWT Allow Groups"
                  help="Limit access to NetBird for the specified group names, e.g., NetBird users. To use the groups, you need to configure them first in your IdP.">
                  <TagInput values={nb.jwt_allow_groups} disabled={off}
                    placeholder="Add a group and press Enter"
                    onChange={(v) => setNb({ jwt_allow_groups: v })} />
                </FormField>
              </SubPanel>
            )}
          </ToggleRow>
        </div>
      </SettingsPanel>

      <SettingsPanel className={CARD}>
        <CategoryHeader icon={Lock} title="Permissions"
          description={isDefaults ? 'Dashboard access defaults for regular users in new tenants.' : "Dashboard access for this account's regular users."} />
        <div className={ROWS}>
          <ToggleRow title="Restrict Regular Users"
            help="Access to the dashboard will be limited and regular users will not be able to view any peers."
            checked={nb.regular_users_view_blocked} disabled={off} onChange={(v) => setNb({ regular_users_view_blocked: v })} />
        </div>
      </SettingsPanel>

      <SettingsPanel className={CARD}>
        <CategoryHeader icon={Network} title="Networks"
          description={isDefaults ? 'Networking and traffic-logging defaults for new tenants.' : "This account's networking and traffic logging."} />
        <div className={DIVIDER}>
          {!isDefaults && (
            <Warning>
              Changing the DNS domain or a network range re-allocates every peer's IP address and can disrupt active connections. Leave a field unchanged to keep the current value.
            </Warning>
          )}
          <FormField label="DNS Domain"
            help={isDefaults
              ? 'Specify a custom peer DNS domain for your network. This should not point to a valid domain to avoid overriding DNS results. Leave empty to keep the tenant\'s default.'
              : 'The custom peer DNS domain for this account. This should not point to a valid domain to avoid overriding DNS results.'}>
            <Input value={nb.dns_domain} disabled={off} placeholder="netbird.cloud"
              onChange={(e) => setNb({ dns_domain: e.target.value })} />
          </FormField>
          <FormField label="Network Range"
            help={isDefaults
              ? 'Specify a custom IPv4 range for your network in CIDR format. All peer IPs will be re-allocated when changed. Leave empty to keep the tenant\'s default.'
              : 'The IPv4 range for this account in CIDR format. All peer IPs are re-allocated when changed.'}>
            <Input value={nb.network_range} disabled={off} placeholder="e.g. 100.64.0.0/16"
              onChange={(e) => setNb({ network_range: e.target.value })} />
          </FormField>
          <FormField label="IPv6 Network Range"
            help={isDefaults
              ? 'Specify a custom IPv6 range for your network in CIDR format. All peer IPv6 addresses will be re-allocated when changed. Leave empty to keep the tenant\'s default.'
              : 'The IPv6 range for this account in CIDR format. All peer IPv6 addresses are re-allocated when changed.'}>
            <Input value={nb.network_range_v6} disabled={off} placeholder="e.g. fd00:1234:5678::/64"
              onChange={(e) => setNb({ network_range_v6: e.target.value })} />
          </FormField>
        </div>
        <div className={ROWS}>
          {isDefaults && (
            <ToggleRow title="Disable IPv6"
              help="Turn IPv6 off on tenants by clearing their IPv6 Enabled Groups (removing all groups is how IPv6 is disabled). When off, the tenant's IPv6 configuration is left untouched."
              checked={!!nb.ipv6_disable} disabled={off} onChange={(v) => setNb({ ipv6_disable: v })} />
          )}
          <ToggleRow title="Routing Peer DNS Resolution"
            help="Resolve DNS for routed domains on the routing peer instead of on the client. Requires NetBird client v0.35 or higher."
            checked={nb.routing_peer_dns_resolution_enabled} disabled={off} onChange={(v) => setNb({ routing_peer_dns_resolution_enabled: v })} />
          <ToggleRow title="Enable Traffic Events"
            help="Enable traffic events for all peers. This requires NetBird client v0.39 or higher."
            checked={nb.network_traffic_logs_enabled} disabled={off}
            onChange={(v) => setNb(trafficEventsPatch(v))}>
            {nb.network_traffic_logs_enabled && (
              <SubPanel disabled={off}>
                <ToggleRow title="Enable Traffic Reporting (Kernel)"
                  help="Traffic reporting is always enabled in userspace, and this setting only applies to kernel. If enabled, network packets and their size will be counted and reported."
                  checked={nb.network_traffic_packet_counter_enabled} disabled={off}
                  onChange={(v) => setNb({ network_traffic_packet_counter_enabled: v })} />
              </SubPanel>
            )}
          </ToggleRow>
        </div>
      </SettingsPanel>

      <SettingsPanel className={CARD}>
        <CategoryHeader icon={MonitorSmartphone} title="Clients"
          description={isDefaults ? 'Client connection defaults for new tenants.' : "This account's client connection settings."} />
        <div className="border-t border-nb-gray-900 pt-4 flex flex-col gap-3">
          <FormField label="Automatic Updates"
            help="Configure how NetBird clients receive update notifications. When enabled, users will be prompted to install the selected version.">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <SelectDropdown value={update.method} disabled={off} showSearch options={AUTO_UPDATE_OPTIONS}
                onChange={(v) => setNb({ auto_update_version: v })} />
              <Input customPrefix="Version" value={update.version}
                disabled={off || update.method !== 'custom'} placeholder="e.g., 0.52.2"
                onChange={(e) => setNb({ auto_update_version: autoUpdateFromVersion(e.target.value) })} />
            </div>
          </FormField>
          <ToggleRow
            title={<><AlertTriangle size={14} className="text-amber-500" />Force Automatic Updates</>}
            help="When enabled, updates are installed automatically in the background without user interaction."
            checked={nb.auto_update_always} disabled={off || update.method === 'disabled'}
            onChange={(v) => setNb({ auto_update_always: v })} />
          {nb.auto_update_always && update.method !== 'disabled' && (
            <Warning>
              Enabling automatic updates will restart the NetBird client during updates, which can temporarily disrupt active connections. Use with caution in production environments.
            </Warning>
          )}
        </div>
        <div className={ROWS}>
          <ToggleRow title="Enable Peer Expose"
            help="When enabled, peers can expose local HTTP services accessible via a public URL."
            checked={nb.peer_expose_enabled} disabled={off} onChange={(v) => setNb({ peer_expose_enabled: v })} />
          <ToggleRow title="Enable Lazy Connections"
            help="Allow to establish connections between peers only when required. This requires NetBird client v0.45 or higher. Changes will only take effect after restarting the clients."
            checked={nb.lazy_connection_enabled} disabled={off} onChange={(v) => setNb({ lazy_connection_enabled: v })} />
          {isDefaults ? (
            <div className={cn('py-3.5 last:pb-0', off && 'opacity-50')}>
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 sm:gap-4">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-nb-gray-100">Reject Hostname Collisions</div>
                  <p className="text-[0.75rem] text-nb-gray-400 mt-0.5">
                    When enabled, registering or renaming a peer to a hostname that is already in use fails instead of receiving a suffix. This applies to ephemeral peers as well. Requires NetBird v0.81 or newer; tenants on an older version are skipped.
                  </p>
                </div>
                <div className="w-full sm:w-48 shrink-0">
                  <SelectDropdown value={hostnameCollisionOption(nb.peer_hostname_collision_rejected)} disabled={off} showSearch
                    options={HOSTNAME_OPTIONS}
                    onChange={(v) => setNb({ peer_hostname_collision_rejected: hostnameCollisionValue(v) })} />
                </div>
              </div>
            </div>
          ) : (
            <ToggleRow title="Reject Hostname Collisions"
              help={typeof nb.peer_hostname_collision_rejected === 'boolean'
                ? 'When enabled, registering or renaming a peer to a hostname that is already in use fails instead of receiving a suffix. This applies to ephemeral peers as well.'
                : 'Not available on this account - requires NetBird v0.81 or newer.'}
              checked={!!nb.peer_hostname_collision_rejected}
              disabled={off || typeof nb.peer_hostname_collision_rejected !== 'boolean'}
              onChange={(v) => setNb({ peer_hostname_collision_rejected: v })} />
          )}
        </div>
      </SettingsPanel>
    </>
  );
}

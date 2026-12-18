import { useEffect, useMemo, useState } from 'react';
import Button from '@nb/components/Button';
import { FormField } from '@/components/access/AccessFormParts';
import { useFeaturePerms, useAdGroups, useUsers } from '@/lib/queries';
import { useSaveFeaturePerms } from '@/lib/mutations';
import { permissionsPayload, type PermSelection } from '@/lib/settingsView';
import type { FeaturePermKey, FeaturePermUser } from '@/lib/types';
import { Feedback, IdSelector, Intro, PanelTitle, SettingsLoading, SettingsPanel } from './SettingsParts';

const FEATURE_PERMS: { key: FeaturePermKey; label: string; description: string }[] = [
  { key: 'activity.all', label: 'View All Activity', description: 'See traffic events of every user and device on the Traffic Events page - not just their own - including the user filter.' },
  { key: 'peers.all', label: 'View All Peers', description: 'See every peer in the account on the Peers page - not just their own devices.' },
  { key: 'audit.view', label: 'View Audit Logs', description: 'Open the Audit Logs pages: App Changes, NetBird Events, IP History and Notifications.' },
  { key: 'temp.manage', label: 'Manage Temporary Access', description: 'Open the Temporary Access page and create, extend, or revoke temporary access grants (including recurring rules).' },
  { key: 'networks.manage', label: 'Manage All Networks', description: 'Admin-grade access to every network: view and edit all resources, routing peers and per-resource policies, and create, rename or delete networks. Includes seeing all peers (needed to pick routing peers) and managing the account\'s DNS: nameservers, zones and records, and DNS settings.' },
  { key: 'proxy.manage', label: 'Manage Reverse Proxy', description: 'Open the Reverse Proxy page (services, access logs) and create new proxy services, including the Expose Docker Container wizard.' },
  { key: 'troubleshoot.all', label: 'Troubleshoot All Peers', description: 'Support desk: pick ANY device on the Troubleshoot page and run diagnostics on it. Read-only - grants no management rights and does not unlock the Peers page.' },
  { key: 'remote.connect', label: 'Browser Remote Access', description: "Open RDP and SSH sessions from the browser (Remote Access page) - only to servers the user's own NetBird access already reaches. Not needed when Remote Access is open to every signed-in user." },
  { key: 'tenants.support', label: 'Tenant Support', description: 'Switch into MSP tenants and fully manage them - like an admin, but only inside a tenant. No admin rights on the main account, no tenant creation or deletion.' },
];

const PERM_KEYS = FEATURE_PERMS.map((p) => p.key);
const EMPTY_SELECTION = { userIds: [] as string[], groupIds: [] as string[] };

export function Permissions() {
  const { data, isLoading } = useFeaturePerms();
  const save = useSaveFeaturePerms();
  const allUsers = useUsers().data;
  const adGroups = useAdGroups().data || [];
  const userRefs = useMemo(
    () => (allUsers || []).filter((u) => !u.is_service_user).map((u) => ({ id: u.id, name: (u.name || u.email || u.id) + (u.email && u.name ? ` (${u.email})` : '') })),
    [allUsers],
  );
  const [sel, setSel] = useState<PermSelection>({});
  const [loadedUsers, setLoadedUsers] = useState<Map<string, FeaturePermUser>>(new Map());
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!data) return;
    const next: PermSelection = {};
    const known = new Map<string, FeaturePermUser>();
    for (const key of PERM_KEYS) {
      const e = data[key] || { users: [], groupIds: [] };
      next[key] = { userIds: e.users.map((u) => u.id), groupIds: e.groupIds || [] };
      e.users.forEach((u) => known.set(u.id, u));
    }
    setSel(next);
    setLoadedUsers(known);
  }, [data]);

  const patch = (key: FeaturePermKey, p: Partial<{ userIds: string[]; groupIds: string[] }>) =>
    setSel((prev) => ({ ...prev, [key]: { ...(prev[key] || EMPTY_SELECTION), ...p } }));

  const onSave = async () => {
    setError('');
    try {
      await save.mutateAsync(permissionsPayload(PERM_KEYS, sel, allUsers || [], loadedUsers));
      setSaved(true); setTimeout(() => setSaved(false), 2000);
    } catch (e) { setError((e as Error).message || 'Failed to save'); }
  };

  if (isLoading) return <SettingsLoading />;
  return (
    <div className="max-w-2xl">
      <Intro>
        Grant specific capabilities to non-admin users - without making them admins. A capability applies to
        anyone selected directly or through one of the selected groups. Admins always have every capability.
      </Intro>

      <div className="flex flex-col gap-4">
        {FEATURE_PERMS.map(({ key, label, description }) => {
          const s = sel[key] || EMPTY_SELECTION;
          return (
            <SettingsPanel key={key}>
              <PanelTitle title={label} description={description} />
              <div className="flex flex-col gap-3">
                <FormField label="Users">
                  <IdSelector options={userRefs} ids={s.userIds} onChange={(ids) => patch(key, { userIds: ids })}
                    placeholder="Select users..." searchPlaceholder="Search users..." />
                </FormField>
                <FormField label="Groups" help="Members of these groups get the capability.">
                  <IdSelector options={adGroups} ids={s.groupIds} onChange={(ids) => patch(key, { groupIds: ids })}
                    placeholder="Select groups..." searchPlaceholder="Search groups..." />
                </FormField>
              </div>
            </SettingsPanel>
          );
        })}

        <div className="flex items-center gap-3">
          <Button variant="primary" onClick={onSave} disabled={save.isPending || !data}>{save.isPending ? 'Saving...' : 'Save'}</Button>
          <Feedback saved={saved} error={error} />
        </div>
      </div>
    </div>
  );
}

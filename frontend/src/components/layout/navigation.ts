import { Home, Activity, ShieldCheck, Shield, Users, FolderGit2, MonitorSmartphone, Network, Settings, Wrench, KeyRound, ClipboardCheck, Globe, Stethoscope, Building2, MonitorPlay, ListChecks, ClipboardList } from 'lucide-react';
import { useViewer } from '@/contexts/ViewerContext';
import { usePendingRequestCount, useMspStatus } from '@/lib/queries';
import { getTenantMode } from '@/lib/api';
import type { AccessPage } from '@/lib/accessManagement';
import { OPS_PATHS } from '@/lib/operationsPages';
import { useAccessPages } from '@/components/access/useAccessPages';
import { useRemoteSessions } from '@/components/remote/RemoteSessions';

export type NavIcon = typeof Activity;

interface NavItem {
  to: string;
  label: string;
  icon: NavIcon;
  adminOnly?: boolean;
  perm?: string;
  accessHub?: boolean;
  accessPage?: AccessPage;
  mspOnly?: boolean;
  visibleInTenantMode?: boolean;
  end?: boolean;
  badge?: 'pendingRequests' | 'remoteSessions';
  remoteAccess?: boolean;
  shell?: Shell;
  nbGroup?: string;
}

export type Shell = 'nb' | 'legacy';

interface NavSection {
  title?: string;
  items: NavItem[];
}

export interface VisibleNavItem {
  to: string;
  label: string;
  icon: NavIcon;
  end?: boolean;
  count: number;
  nbGroup?: string;
}

export interface VisibleNavSection {
  title?: string;
  items: VisibleNavItem[];
}

const NAV: NavSection[] = [
  {
    items: [
      { to: '/', label: 'Home', icon: Home, end: true, visibleInTenantMode: true },
      { to: '/events/traffic', label: 'Traffic Events', icon: Activity, visibleInTenantMode: true },
    ],
  },
  {
    title: 'Identity',
    items: [
      { to: '/peers', label: 'Peers', icon: MonitorSmartphone, visibleInTenantMode: true },
      { to: '/users', label: 'Users & Groups', icon: Users, adminOnly: true, visibleInTenantMode: true, shell: 'legacy' },
      { to: '/users', label: 'Users', icon: Users, adminOnly: true, visibleInTenantMode: true, shell: 'nb' },
      { to: '/groups', label: 'Groups', icon: FolderGit2, adminOnly: true, visibleInTenantMode: true, shell: 'nb' },
    ],
  },
  {
    title: 'Network',
    items: [
      { to: '/policies', label: 'Policies', icon: Shield, adminOnly: true, visibleInTenantMode: true, nbGroup: 'Access Control' },
      { to: '/posture-checks', label: 'Posture Checks', icon: ListChecks, adminOnly: true, visibleInTenantMode: true, nbGroup: 'Access Control' },
      { to: '/networks', label: 'Networks', icon: Network, visibleInTenantMode: true },
      { to: '/reverse-proxy', label: 'Reverse Proxy', icon: Globe, adminOnly: true, perm: 'proxy.manage', visibleInTenantMode: true, shell: 'legacy' },
      { to: '/reverse-proxy/services', label: 'Services', icon: Globe, adminOnly: true, perm: 'proxy.manage', visibleInTenantMode: true, shell: 'nb', nbGroup: 'Reverse Proxy' },
      { to: '/reverse-proxy/domains', label: 'Domains', icon: Globe, adminOnly: true, perm: 'proxy.manage', visibleInTenantMode: true, shell: 'nb', nbGroup: 'Reverse Proxy' },
      { to: '/reverse-proxy/clusters', label: 'Clusters', icon: Globe, adminOnly: true, perm: 'proxy.manage', visibleInTenantMode: true, shell: 'nb', nbGroup: 'Reverse Proxy' },
      { to: '/reverse-proxy/logs', label: 'Access Logs', icon: Globe, adminOnly: true, perm: 'proxy.manage', visibleInTenantMode: true, shell: 'nb', nbGroup: 'Reverse Proxy' },
    ],
  },
  {
    title: 'Access',
    items: [
      { to: '/remote-access', label: 'Remote Access', icon: MonitorPlay, remoteAccess: true, badge: 'remoteSessions' },
      { to: '/request-access', label: 'Request Access', icon: KeyRound },
      { to: '/access', label: 'Access Management', icon: ClipboardCheck, accessHub: true, badge: 'pendingRequests', visibleInTenantMode: true, shell: 'legacy' },
      { to: '/access/requests', label: 'Access Requests', icon: ClipboardCheck, accessPage: 'requests', badge: 'pendingRequests', visibleInTenantMode: true, shell: 'nb', nbGroup: 'Access Management' },
      { to: '/access/temporary', label: 'Temporary Access', icon: ClipboardCheck, accessPage: 'grants', visibleInTenantMode: true, shell: 'nb', nbGroup: 'Access Management' },
      { to: '/access/review', label: 'Access Review', icon: ClipboardCheck, accessPage: 'review', visibleInTenantMode: true, shell: 'nb', nbGroup: 'Access Management' },
      { to: '/access/check', label: 'Access Check', icon: ClipboardCheck, accessPage: 'check', visibleInTenantMode: true, shell: 'nb', nbGroup: 'Access Management' },
    ],
  },
  {
    title: 'Administration',
    items: [
      { to: '/events/app-changes', label: 'Audit Logs', icon: ShieldCheck, adminOnly: true, perm: 'audit.view', visibleInTenantMode: true, shell: 'legacy' },
      { to: '/events/app-changes', label: 'App Changes', icon: ShieldCheck, adminOnly: true, perm: 'audit.view', visibleInTenantMode: true, shell: 'nb', nbGroup: 'Audit Logs' },
      { to: '/events/audit', label: 'NetBird Events', icon: ShieldCheck, adminOnly: true, perm: 'audit.view', visibleInTenantMode: true, shell: 'nb', nbGroup: 'Audit Logs' },
      { to: '/events/ip-history', label: 'IP History', icon: ShieldCheck, adminOnly: true, perm: 'audit.view', visibleInTenantMode: true, shell: 'nb', nbGroup: 'Audit Logs' },
      { to: '/events/notifications', label: 'Notifications', icon: ShieldCheck, adminOnly: true, perm: 'audit.view', shell: 'nb', nbGroup: 'Audit Logs' },
      { to: '/tenants', label: 'Tenants', icon: Building2, adminOnly: true, mspOnly: true, shell: 'legacy' },
      { to: '/tenants', label: 'Tenants', icon: Building2, adminOnly: true, mspOnly: true, shell: 'nb', nbGroup: 'Tenants', end: true },
      { to: '/tenants/fleet-report', label: 'Fleet Report', icon: ClipboardList, adminOnly: true, mspOnly: true, shell: 'nb', nbGroup: 'Tenants' },
      { to: '/operations', label: 'Operations', icon: Wrench, adminOnly: true, visibleInTenantMode: true, shell: 'legacy' },
      { to: OPS_PATHS.health, label: 'System Health', icon: Wrench, adminOnly: true, visibleInTenantMode: true, shell: 'nb', nbGroup: 'Operations' },
      { to: OPS_PATHS.remote, label: 'Remote Access Health', icon: Wrench, adminOnly: true, shell: 'nb', nbGroup: 'Operations' },
      { to: OPS_PATHS.automation, label: 'Automation', icon: Wrench, adminOnly: true, visibleInTenantMode: true, shell: 'nb', nbGroup: 'Operations' },
      { to: OPS_PATHS.profiles, label: 'Access Profiles', icon: Wrench, adminOnly: true, visibleInTenantMode: true, shell: 'nb', nbGroup: 'Operations' },
      { to: OPS_PATHS.access, label: 'Network Access', icon: Wrench, adminOnly: true, visibleInTenantMode: true, shell: 'nb', nbGroup: 'Operations' },
      { to: OPS_PATHS.blocklist, label: 'Blocklist', icon: Wrench, adminOnly: true, visibleInTenantMode: true, shell: 'nb', nbGroup: 'Operations' },
      { to: OPS_PATHS.filtering, label: 'Event Filtering', icon: Wrench, adminOnly: true, visibleInTenantMode: true, shell: 'nb', nbGroup: 'Operations' },
      { to: OPS_PATHS.cleanup, label: 'Cleanup', icon: Wrench, adminOnly: true, visibleInTenantMode: true, shell: 'nb', nbGroup: 'Operations' },
      { to: '/settings', label: 'Settings', icon: Settings, adminOnly: true, visibleInTenantMode: true },
    ],
  },
];

export const TROUBLESHOOT_ITEM = { to: '/troubleshoot', label: 'Troubleshoot', icon: Stethoscope };

export function useNavSections(shell: Shell): VisibleNavSection[] {
  const { restricted, tenantAdmin, canApprove, can, viewer } = useViewer();
  const allowedAccess = useAccessPages();
  const mspAvailable = !!useMspStatus(!restricted).data?.available;
  const inTenantMode = !!getTenantMode();
  const pending = usePendingRequestCount(canApprove && !inTenantMode).data?.count || 0;
  const openSessions = useRemoteSessions().count;

  const visible = (n: NavItem) => {
    if (n.shell && n.shell !== shell) return false;
    if (inTenantMode && !n.visibleInTenantMode) return false;
    if (n.mspOnly && (!mspAvailable || restricted)) return false;
    if (n.remoteAccess) return !!viewer?.remoteAccess;
    if (n.accessPage) return allowedAccess.includes(n.accessPage);
    if (n.accessHub) return allowedAccess.length > 0;
    if (n.adminOnly && !tenantAdmin && !(n.perm && can(n.perm))) return false;
    return true;
  };
  const countOf = (n: NavItem) => (n.badge === 'pendingRequests' ? pending : n.badge === 'remoteSessions' ? openSessions : 0);

  return NAV
    .map((s) => ({
      title: s.title,
      items: s.items.filter(visible).map((n) => ({ to: n.to, label: n.label, icon: n.icon, end: n.end, count: countOf(n), nbGroup: n.nbGroup })),
    }))
    .filter((s) => s.items.length > 0);
}

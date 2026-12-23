import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { legacyProxyPath } from '@/lib/proxyPages';
import { AUDIT_PATHS, legacyAdminPath } from '@/lib/auditPages';
import { legacyAccessPath, type AccessPage } from '@/lib/accessManagement';
import { legacyOperationsPath, OPS_PATHS, opsPageAvailable, type OpsPage } from '@/lib/operationsPages';
import { movedSettingsTab } from '@/lib/settingsView';
import { useAccessPages } from '@/components/access/useAccessPages';
import { RemoteLayout } from '@/components/layout/RemoteLayout';
import { RemoteSessionsProvider } from '@/components/remote/RemoteSessions';
import { useViewer } from '@/contexts/ViewerContext';
import { currentLaunchLink, getTenantMode, switchAccount } from '@/lib/api';
import Button from '@nb/components/Button';
import { NbControls } from '@/components/remote/flow';
import type { ReactNode } from 'react';

const NbLayout = lazy(() => import('@/components/layout/NbLayout'));
const NbHome = lazy(() => import('@nb/app/(dashboard)/home/page'));
const NbPeers = lazy(() => import('@nb/app/(dashboard)/peers/page'));
const NbPeer = lazy(() => import('@nb/app/(dashboard)/peer/page'));
const NbUsers = lazy(() => import('@nb/app/(dashboard)/team/users/page'));
const NbUser = lazy(() => import('@nb/app/(dashboard)/team/user/page'));
const NbGroups = lazy(() => import('@nb/app/(dashboard)/groups/page'));
const NbGroup = lazy(() => import('@nb/app/(dashboard)/group/page'));
const Credits = lazy(() => import('@/pages/Credits'));
const NbNetworks = lazy(() => import('@nb/app/(dashboard)/networks/page'));
const NbNetwork = lazy(() => import('@nb/app/(dashboard)/network/page'));
const NbAccessControl = lazy(() => import('@nb/app/(dashboard)/access-control/page'));
const NbPostureChecks = lazy(() => import('@nb/app/(dashboard)/posture-checks/page'));
const NbDnsNameservers = lazy(() => import('@nb/app/(dashboard)/dns/nameservers/page'));
const NbDnsZones = lazy(() => import('@nb/app/(dashboard)/dns/zones/page'));
const NbDnsSettings = lazy(() => import('@nb/app/(dashboard)/dns/settings/page'));
const NbProxyServices = lazy(() => import('@nb/app/(dashboard)/reverse-proxy/services/page'));
const NbProxyDomains = lazy(() => import('@nb/app/(dashboard)/reverse-proxy/custom-domains/page'));
const NbProxyClusters = lazy(() => import('@nb/app/(dashboard)/reverse-proxy/clusters/page'));
const NbProxyLogs = lazy(() => import('@nb/app/(dashboard)/reverse-proxy/logs/page'));
const NbTrafficEvents = lazy(() => import('@nb/app/(dashboard)/events/traffic/page'));
const NbAppChanges = lazy(() => import('@nb/app/(dashboard)/events/app-changes/page'));
const NbNetbirdEvents = lazy(() => import('@nb/app/(dashboard)/events/audit/page'));
const NbIpHistory = lazy(() => import('@nb/app/(dashboard)/events/ip-history/page'));
const NbNotifications = lazy(() => import('@nb/app/(dashboard)/events/notifications/page'));
const NbTenants = lazy(() => import('@nb/app/(dashboard)/(cloud)/tenants/page'));
const NbFleetReport = lazy(() => import('@nb/app/(dashboard)/(cloud)/tenants/fleet-report/page'));
const NbAccessRequests = lazy(() => import('@nb/app/(dashboard)/access/requests/page'));
const NbTemporaryAccess = lazy(() => import('@nb/app/(dashboard)/access/temporary/page'));
const NbAccessReview = lazy(() => import('@nb/app/(dashboard)/access/review/page'));
const NbAccessCheck = lazy(() => import('@nb/app/(dashboard)/access/check/page'));
const NbSystemHealth = lazy(() => import('@nb/app/(dashboard)/operations/health/page'));
const NbRemoteAccessHealth = lazy(() => import('@nb/app/(dashboard)/operations/remote-access/page'));
const NbAutomation = lazy(() => import('@nb/app/(dashboard)/operations/automation/page'));
const NbAccessProfiles = lazy(() => import('@nb/app/(dashboard)/operations/access-profiles/page'));
const NbNetworkAccess = lazy(() => import('@nb/app/(dashboard)/operations/network-access/page'));
const NbBlocklist = lazy(() => import('@nb/app/(dashboard)/operations/blocklist/page'));
const NbEventFiltering = lazy(() => import('@nb/app/(dashboard)/operations/event-filtering/page'));
const NbCleanup = lazy(() => import('@nb/app/(dashboard)/operations/cleanup/page'));
const NbSettings = lazy(() => import('@nb/app/(dashboard)/settings/page'));
const RequestAccess = lazy(() => import('@/pages/RequestAccess'));
const NbTroubleshoot = lazy(() => import('@nb/app/(dashboard)/troubleshoot/page'));
const RemoteAccess = lazy(() => import('@/pages/RemoteAccess'));

// Admin-only pages: non-admins are bounced. `tenantAdmin` lets a Tenant Support holder
// through WHILE managing a tenant (server treats them as admin there); outside tenant mode
// tenantAdmin === isAdmin, so main-account behavior is unchanged for everyone.
function AdminRoute({ children }: { children: ReactNode }) {
  const { tenantAdmin } = useViewer();
  return tenantAdmin ? <>{children}</> : <Navigate to="/" replace />;
}

function AccessPageRoute({ page, children }: { page: AccessPage; children: ReactNode }) {
  return useAccessPages().includes(page) ? <>{children}</> : <Navigate to="/access" replace />;
}

function LegacyAccessRedirect({ section }: { section?: AccessPage }) {
  const pages = useAccessPages();
  const { search } = useLocation();
  return <Navigate to={legacyAccessPath(search, pages, section)} replace />;
}

// Pages open to admins AND holders of a fine-grained feature permission (Settings → Permissions).
function PermRoute({ perm, children }: { perm: string; children: ReactNode }) {
  const { can, tenantAdmin } = useViewer();
  return (can(perm) || tenantAdmin) ? <>{children}</> : <Navigate to="/" replace />;
}

// While MANAGING an MSP tenant, only the live-management pages exist - anything stateful
// (history, app features, settings) belongs to the main account and bounces to Peers.
// Mirrors the server-side allowlist, which is the actual enforcement.
function TenantSafeRoute({ children }: { children: ReactNode }) {
  if (!getTenantMode()) return <>{children}</>;
  // A launch link from another system: say where it opens instead of dropping it.
  if (currentLaunchLink()) return <LaunchInMainAccount />;
  return <Navigate to="/peers" replace />;
}

function PostureTabRedirect({ children }: { children: ReactNode }) {
  const [params] = useSearchParams();
  return params.get('tab') === 'posture' ? <Navigate to="/posture-checks" replace /> : <>{children}</>;
}

function ReverseProxyRedirect() {
  const [params] = useSearchParams();
  return <Navigate to={legacyProxyPath(params.get('tab'))} replace />;
}

function AdminTabRedirect() {
  const [params] = useSearchParams();
  return <Navigate to={legacyAdminPath(params.get('tab'), !!getTenantMode())} replace />;
}

function OperationsRedirect({ tab }: { tab?: OpsPage }) {
  const { search } = useLocation();
  return <Navigate to={legacyOperationsPath(tab ? `?tab=${tab}` : search, !!getTenantMode())} replace />;
}

function SettingsTabRedirect({ children }: { children: ReactNode }) {
  const [params] = useSearchParams();
  const moved = movedSettingsTab(params.get('tab'));
  return moved ? <Navigate to={legacyOperationsPath(`?tab=${moved}`, !!getTenantMode())} replace /> : <>{children}</>;
}

function OpsRoute({ page, children }: { page: OpsPage; children: ReactNode }) {
  if (!opsPageAvailable(page, !!getTenantMode())) return <Navigate to={OPS_PATHS.health} replace />;
  return <AdminRoute>{children}</AdminRoute>;
}

function MainAccountOnly({ children }: { children: ReactNode }) {
  return getTenantMode() ? <Navigate to={AUDIT_PATHS.appChanges} replace /> : <>{children}</>;
}

function LaunchInMainAccount() {
  return (
    <div className="max-w-xl rounded-xl border border-netbird/40 bg-netbird/5 p-5">
      <h1 className="text-lg font-semibold text-nb-gray-900 dark:text-nb-gray-100">Open The Connection In The Main Account</h1>
      <p className="mt-2 text-sm text-nb-gray-600 dark:text-nb-gray-300">
        You were sent here to open a remote connection. Remote connections open in the main account, and this tab is managing a tenant.
      </p>
      <NbControls>
        <Button variant="primary" size="sm" className="mt-4" onClick={() => switchAccount(null, currentLaunchLink() || '/')}>
          Switch To The Main Account And Connect
        </Button>
      </NbControls>
    </div>
  );
}

export default function App() {
  return (
    // Browser remote sessions live above both shells, so moving between the portal and the
    // Remote Access page keeps them open.
    <RemoteSessionsProvider>
    <Routes>
      {/* Remote Access is a page of its own: no sidebar or portal top bar. Same address as
          before, so launch links (/remote-access?launch=...) keep working. */}
      <Route path="remote-access" element={<RemoteLayout />}>
        <Route index element={<TenantSafeRoute><RemoteAccess /></TenantSafeRoute>} />
      </Route>
      <Route path="request-access" element={<RemoteLayout />}>
        <Route index element={<TenantSafeRoute><RequestAccess /></TenantSafeRoute>} />
      </Route>
      <Route element={<Suspense fallback={<div className="min-h-screen" />}><NbLayout /></Suspense>}>
        <Route index element={<NbHome />} />
        <Route path="peers" element={<NbPeers />} />
        <Route path="peers/:id" element={<NbPeer />} />
        <Route path="users" element={<AdminRoute><NbUsers /></AdminRoute>} />
        <Route path="users/:id" element={<NbUser />} />
        <Route path="groups" element={<AdminRoute><NbGroups /></AdminRoute>} />
        <Route path="groups/:id" element={<AdminRoute><NbGroup /></AdminRoute>} />
        <Route path="policies" element={<AdminRoute><NbAccessControl /></AdminRoute>} />
        <Route path="posture-checks" element={<AdminRoute><NbPostureChecks /></AdminRoute>} />
        <Route path="networks" element={<NbNetworks />} />
        <Route path="networks/:id" element={<NbNetwork />} />
        <Route path="dns" element={<Navigate to="/dns/nameservers" replace />} />
        <Route path="dns/nameservers" element={<PermRoute perm="networks.manage"><NbDnsNameservers /></PermRoute>} />
        <Route path="dns/zones" element={<PermRoute perm="networks.manage"><NbDnsZones /></PermRoute>} />
        <Route path="dns/settings" element={<PermRoute perm="networks.manage"><NbDnsSettings /></PermRoute>} />
        <Route path="reverse-proxy" element={<PermRoute perm="proxy.manage"><ReverseProxyRedirect /></PermRoute>} />
        <Route path="reverse-proxy/services" element={<PermRoute perm="proxy.manage"><NbProxyServices /></PermRoute>} />
        <Route path="reverse-proxy/domains" element={<PermRoute perm="proxy.manage"><NbProxyDomains /></PermRoute>} />
        <Route path="reverse-proxy/clusters" element={<PermRoute perm="proxy.manage"><NbProxyClusters /></PermRoute>} />
        <Route path="reverse-proxy/logs" element={<PermRoute perm="proxy.manage"><NbProxyLogs /></PermRoute>} />
        <Route path="events/traffic" element={<NbTrafficEvents />} />
        <Route path="events/app-changes" element={<PermRoute perm="audit.view"><NbAppChanges /></PermRoute>} />
        <Route path="events/audit" element={<PermRoute perm="audit.view"><NbNetbirdEvents /></PermRoute>} />
        <Route path="events/ip-history" element={<PermRoute perm="audit.view"><NbIpHistory /></PermRoute>} />
        <Route path="events/notifications" element={<PermRoute perm="audit.view"><MainAccountOnly><NbNotifications /></MainAccountOnly></PermRoute>} />
        <Route path="tenants" element={<TenantSafeRoute><AdminRoute><NbTenants /></AdminRoute></TenantSafeRoute>} />
        <Route path="tenants/fleet-report" element={<TenantSafeRoute><AdminRoute><NbFleetReport /></AdminRoute></TenantSafeRoute>} />
        <Route path="access" element={<LegacyAccessRedirect />} />
        <Route path="access/requests" element={<AccessPageRoute page="requests"><NbAccessRequests /></AccessPageRoute>} />
        <Route path="access/temporary" element={<AccessPageRoute page="grants"><NbTemporaryAccess /></AccessPageRoute>} />
        <Route path="access/review" element={<AccessPageRoute page="review"><NbAccessReview /></AccessPageRoute>} />
        <Route path="access/check" element={<AccessPageRoute page="check"><NbAccessCheck /></AccessPageRoute>} />
        <Route path="temporary-access" element={<LegacyAccessRedirect section="grants" />} />
        <Route path="access-requests" element={<LegacyAccessRedirect section="requests" />} />
        <Route path="access-review" element={<LegacyAccessRedirect section="review" />} />
        <Route path="operations" element={<AdminRoute><OperationsRedirect /></AdminRoute>} />
        <Route path="operations/health" element={<OpsRoute page="health"><NbSystemHealth /></OpsRoute>} />
        <Route path="operations/remote-access" element={<OpsRoute page="remote"><NbRemoteAccessHealth /></OpsRoute>} />
        <Route path="operations/automation" element={<OpsRoute page="automation"><NbAutomation /></OpsRoute>} />
        <Route path="operations/access-profiles" element={<OpsRoute page="profiles"><NbAccessProfiles /></OpsRoute>} />
        <Route path="operations/network-access" element={<OpsRoute page="access"><NbNetworkAccess /></OpsRoute>} />
        <Route path="operations/blocklist" element={<OpsRoute page="blocklist"><NbBlocklist /></OpsRoute>} />
        <Route path="operations/event-filtering" element={<OpsRoute page="filtering"><NbEventFiltering /></OpsRoute>} />
        <Route path="operations/cleanup" element={<OpsRoute page="cleanup"><NbCleanup /></OpsRoute>} />
        <Route path="automation" element={<AdminRoute><OperationsRedirect tab="automation" /></AdminRoute>} />
        <Route path="cleanup" element={<AdminRoute><OperationsRedirect tab="cleanup" /></AdminRoute>} />
        <Route path="settings" element={<AdminRoute><PostureTabRedirect><SettingsTabRedirect><NbSettings /></SettingsTabRedirect></PostureTabRedirect></AdminRoute>} />
        <Route path="credits" element={<Credits />} />
        <Route path="troubleshoot" element={<NbTroubleshoot />} />
        <Route path="activity" element={<Navigate to="/events/traffic" replace />} />
        <Route path="admin" element={<PermRoute perm="audit.view"><AdminTabRedirect /></PermRoute>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
    </RemoteSessionsProvider>
  );
}

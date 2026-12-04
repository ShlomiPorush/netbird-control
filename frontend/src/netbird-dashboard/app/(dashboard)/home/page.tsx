import { type ReactNode, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle, Clock, ExternalLinkIcon, Inbox, KeyRound, Layers3, MonitorSmartphone, Network as NetworkIcon,
  Shield, Users as UsersIcon, Workflow, X, Activity as ActivityLucide, CheckCircle2,
} from 'lucide-react';
import Badge from '@nb/components/Badge';
import { buttonVariants } from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import InlineLink from '@nb/components/InlineLink';
import { NoPeersGettingStarted } from '@nb/components/NoPeersGettingStarted';
import Paragraph from '@nb/components/Paragraph';
import { ActivityEntryRow } from '@nb/modules/activity/ActivityEntryRow';
import { Value } from '@nb/modules/activity/ActivityDescription';
import { getColorFromCode } from '@nb/modules/activity/utils';
import { cn } from '@nb/utils/helpers';
import { incidentStatusLabel, useCloudStatusAlert } from '@/components/admin/CloudStatus';
import { AppChangeIcon } from '@/components/audit/AppChangeIcon';
import { AttentionRow, EmptyLine, HomePanel, SeeAll, StatTile } from '@/components/home/HomeParts';
import { chartTotalLine, HourlyChart } from '@/components/home/HourlyChart';
import { INGESTION_SETTINGS_PATH, ingestionProblemText, useIngestionAttention } from '@/components/IngestionProblems';
import { useViewer } from '@/contexts/ViewerContext';
import { getTenantMode } from '@/lib/api';
import { actionLabel } from '@/lib/auditLabels';
import { expiresWithinDay, plural, TRAFFIC_LAST_24H_PATH } from '@/lib/home';
import { formatMaybeDate, formatTimestamp } from '@/lib/logfmt';
import { useDismissNbNotice } from '@/lib/mutations';
import {
  useAccessRequests, useAuditLog, useAutomations, useBillingSummary, useDiagNotices, useHourlyStats, useMyAccessRequests,
  useNetworks, usePeers, usePolicies, useResourceConflicts, useReverseProxyStatus, useTemporaryAccessGrants, useUsers,
} from '@/lib/queries';
import { ucLabel } from '@/lib/str';
import type { AuditEvent } from '@/lib/types';

export default function HomePage() {
  const { restricted } = useViewer();
  return restricted ? <PersonalHome /> : <AdminHome />;
}

const linkButton = (variant: 'primary' | 'secondary') =>
  cn(buttonVariants({ variant, size: 'sm', border: 1, rounded: true }));

function HomeHeader({ title, description, actions }: { title: string; description: string; actions: ReactNode }) {
  return (
    <div className="p-default py-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <h1>{title}</h1>
        <Paragraph>{description}</Paragraph>
      </div>
      <div className="flex flex-wrap gap-3">{actions}</div>
    </div>
  );
}

function CloudStatusCallout() {
  const { alert } = useCloudStatusAlert();
  if (!alert) return null;
  return (
    <Callout
      variant={alert.bad ? 'error' : 'warning'}
      icon={<AlertTriangle size={14} className="shrink-0 relative top-[3px]" />}
      data-testid="home-cloud-status"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-medium">{alert.title}</span>
        <InlineLink href={alert.pageUrl} target="_blank">status.netbird.io <ExternalLinkIcon size={12} /></InlineLink>
      </div>
      {alert.affected && <div className="mt-1">Affected: {alert.affected}</div>}
      {alert.incidents.map((i) => (
        <div key={i.id} className="mt-2">
          <div className="flex flex-wrap items-center gap-x-2">
            <span className="font-medium">{i.name}</span>
            {i.status && <span>({incidentStatusLabel(i.status)})</span>}
          </div>
          {i.latestUpdate && <div className="line-clamp-2">{i.latestUpdate}</div>}
          <div className="text-xs opacity-80">
            {i.startedAt && <>Started {formatTimestamp(i.startedAt)}. </>}
            <InlineLink href={i.url} target="_blank">Details <ExternalLinkIcon size={12} /></InlineLink>
          </div>
        </div>
      ))}
    </Callout>
  );
}

function IngestionRows({ attention }: { attention: ReturnType<typeof useIngestionAttention> }) {
  return (
    <>
      {attention.checking && <p className="text-xs text-nb-gray-400">Checking whether NetBird events are arriving…</p>}
      {attention.problems.map((p) => {
        const { title, detail } = ingestionProblemText(p);
        return (
          <AttentionRow
            key={`ingest-${p.kind}`}
            to={INGESTION_SETTINGS_PATH}
            danger
            icon={<AlertTriangle size={15} className="text-red-500" />}
            title={title}
            detail={detail}
            badge={<Badge variant="red">Ingestion</Badge>}
          />
        );
      })}
      {attention.unavailable && (
        <AttentionRow
          to={INGESTION_SETTINGS_PATH}
          icon={<AlertTriangle size={15} className="text-yellow-500" />}
          title="Event Ingestion Status Unavailable"
          detail="The app could not check whether NetBird events are arriving."
        />
      )}
    </>
  );
}

type NetName = (action: string, target?: string) => string;

function RecentChange({ ev, netName }: { ev: AuditEvent; netName: NetName }) {
  const actor = ev.actor_name || ev.actor_email || 'Unknown';
  const target = netName(ev.action, ev.target);
  return (
    <ActivityEntryRow
      testId="home-change"
      icon={<AppChangeIcon action={ev.action} />}
      color={getColorFromCode(ev.action)}
      user={{ id: ev.actor_id, name: actor, email: ev.actor_name && ev.actor_email ? ev.actor_email : undefined }}
      time={formatTimestamp(ev.timestamp)}
      description={
        <span className="inline-flex flex-wrap items-center gap-x-1.5 min-w-0">
          <span>{actionLabel(ev.action)}</span>
          {target && <Value className="max-h-none break-all">{target}</Value>}
        </span>
      }
    />
  );
}

function TrafficPanel({ title }: { title: string }) {
  const hourly = useHourlyStats(24).data || [];
  return (
    <HomePanel
      title={title}
      description={hourly.some((d) => d.count) ? chartTotalLine(hourly) : 'Traffic events per hour.'}
      action={<SeeAll to={TRAFFIC_LAST_24H_PATH} />}
      testId="home-traffic"
    >
      <HourlyChart data={hourly} />
    </HomePanel>
  );
}

function AdminHome() {
  const { canApprove, isAdmin, tenantAdmin } = useViewer();
  const inTenant = !!getTenantMode();
  const dismissNotice = useDismissNbNotice();
  const peersQuery = usePeers();
  const peers = peersQuery.data || [];
  const users = useUsers().data || [];
  const networks = useNetworks().data;
  const policies = usePolicies().data || [];
  const requests = useAccessRequests(undefined, canApprove && !inTenant).data || [];
  const grants = useTemporaryAccessGrants().data || [];
  const automations = useAutomations().data || [];
  const audit = useAuditLog({ page: 1, per_page: 5 }).data?.events || [];
  const rproxy = useReverseProxyStatus().data;
  const billed = useBillingSummary().data?.billedUsers;
  const conflicts = useResourceConflicts().data?.conflicts || [];
  const nbNotices = useDiagNotices().data?.notices || [];
  const ingestion = useIngestionAttention(tenantAdmin);

  const netName = useMemo<NetName>(() => {
    const names = new Map((networks || []).map((n) => [n.id, n.name || n.id]));
    return (action, target) => (target && action.startsWith('network.') && names.has(target) ? names.get(target)! : (target || ''));
  }, [networks]);

  const online = peers.filter((p) => p.connected).length;
  const servers = peers.filter((p) => p.kind === 'server');
  const endUsers = peers.filter((p) => p.kind !== 'server');
  const resourceCount = (networks || []).reduce((sum, n) => sum + (n.resources || 0), 0);
  const humanUsers = users.filter((u) => !u.is_service_user).length;
  const pending = requests.filter((r) => r.status === 'pending');
  const activeGrants = grants.filter((g) => g.status === 'active');
  const expiring = activeGrants.filter((g) => expiresWithinDay(g.expiresAt));
  const nonCompliant = peers.filter((p) => p.approval_required && !p.force_approved);
  const failedAutomations = automations.filter((a) => a.enabled && a.lastStatus === 'error');
  const allClear = !pending.length && !expiring.length && !nonCompliant.length && !failedAutomations.length
    && !conflicts.length && !nbNotices.length && ingestion.settled && !ingestion.count;
  const noPeers = peersQuery.isSuccess && peers.length === 0;
  const dedicatedClusters = rproxy?.available && !rproxy.readError ? rproxy.clusters.filter((c) => c.type !== 'shared') : [];

  return (
    <>
      <HomeHeader
        title="Overview"
        description="A live snapshot of your NetBird network: what's healthy and what needs your attention."
        actions={<>
          {pending.length > 0 && (
            <Link to="/access-requests" className={linkButton('primary')} data-testid="home-review-requests">
              <Inbox size={16} /> Review {plural(pending.length, 'Request')}
            </Link>
          )}
          <Link to="/temporary-access" className={linkButton('secondary')}><Clock size={16} /> Grant Access</Link>
          <Link to="/networks" className={linkButton('secondary')}><Layers3 size={16} /> Add Resource</Link>
        </>}
      />

      <div className="p-default pb-10 flex flex-col gap-6">
        <CloudStatusCallout />

        {noPeers ? (
          <div className="rounded-lg border border-nb-gray-900 overflow-hidden" data-testid="home-get-started">
            <NoPeersGettingStarted showBackground={true} />
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 2xl:grid-cols-6 gap-4" data-testid="home-stats">
            <StatTile
              icon={<MonitorSmartphone size={16} />}
              label="Peers Online"
              value={<>{online}<span className="text-base text-nb-gray-400"> / {peers.length}</span></>}
              sub={`Servers ${servers.filter((p) => p.connected).length}/${servers.length}, End Users ${endUsers.filter((p) => p.connected).length}/${endUsers.length}`}
              to="/peers?status=online"
            />
            <StatTile icon={<UsersIcon size={16} />} label="Users" value={humanUsers} sub={billed != null ? `${billed} billed` : undefined} to="/users" />
            <StatTile icon={<NetworkIcon size={16} />} label="Networks" value={(networks || []).length} sub={plural(resourceCount, 'resource')} to="/networks" />
            <StatTile icon={<Shield size={16} />} label="Policies" value={policies.length} to="/policies" />
            {!inTenant && <StatTile icon={<Inbox size={16} />} label="Pending Requests" value={pending.length} to="/access-requests" />}
            <StatTile icon={<Clock size={16} />} label="Active Grants" value={activeGrants.length} to="/temporary-access" />
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 items-start gap-6">
          <HomePanel
            title="Needs Attention"
            description="Requests, expiring access, devices and problems waiting on you."
            action={pending.length > 0 ? <SeeAll to="/access-requests" /> : undefined}
            testId="home-attention"
          >
            {allClear ? (
              <p className="flex items-center justify-center gap-2 py-6 text-sm text-nb-gray-400" data-testid="home-all-clear">
                <CheckCircle2 size={16} className="text-green-500" /> All clear. Nothing is waiting on you.
              </p>
            ) : (
              <div className="flex flex-col gap-2.5">
                <IngestionRows attention={ingestion} />
                {pending.slice(0, 4).map((r) => (
                  <AttentionRow
                    key={r.id}
                    to="/access-requests"
                    icon={<Inbox size={15} className="text-netbird" />}
                    title={r.requesterName}
                    detail={r.targets.map((t) => t.name || t.id).join(', ')}
                    badge={<Badge variant="netbird">Pending</Badge>}
                  />
                ))}
                {expiring.slice(0, 3).map((g) => (
                  <AttentionRow
                    key={g.id}
                    to="/temporary-access"
                    icon={<Clock size={15} className="text-yellow-500" />}
                    title={g.userLabel}
                    detail={`Access expires ${formatMaybeDate(g.expiresAt)}`}
                    badge={<Badge variant="blue">Expiring</Badge>}
                  />
                ))}
                {nonCompliant.slice(0, 3).map((p) => (
                  <AttentionRow
                    key={p.id}
                    to={`/peers/${encodeURIComponent(p.id)}`}
                    icon={<AlertTriangle size={15} className="text-yellow-500" />}
                    title={`${p.name || p.dns_label || p.id}${p.owner_email ? `, ${p.owner_email}` : ''}`}
                    detail={p.disapproval_reason ? `Blocked: ${p.disapproval_reason}` : 'Non-compliant, awaiting approval'}
                  />
                ))}
                {nonCompliant.length > 3 && (
                  <AttentionRow
                    to="/peers"
                    icon={<AlertTriangle size={15} className="text-yellow-500" />}
                    title={`+${nonCompliant.length - 3} more non-compliant device${nonCompliant.length - 3 === 1 ? '' : 's'}`}
                  />
                )}
                {conflicts.slice(0, 3).map((c, i) => (
                  <AttentionRow
                    key={`conflict-${i}`}
                    to={`/networks/${encodeURIComponent(c.networkId)}`}
                    danger
                    icon={<AlertTriangle size={15} className="text-red-500" />}
                    title={`Address conflict in ${(c.networks || [{ name: c.networkName }]).map((n) => n.name).join(' + ')}: ${c.resources.map((r) => r.name).join(' + ')}`}
                    detail={`${c.address}, ${c.overlapCount === -1 ? 'everyone affected' : `${plural(c.overlapCount, 'user')} with unpredictable access`}${c.crossNetwork ? ', cross-network' : ''}`}
                    badge={<Badge variant="red">Conflict</Badge>}
                  />
                ))}
                {conflicts.length > 3 && (
                  <AttentionRow
                    to="/networks"
                    danger
                    icon={<AlertTriangle size={15} className="text-red-500" />}
                    title={`+${conflicts.length - 3} more address conflict${conflicts.length - 3 === 1 ? '' : 's'}`}
                  />
                )}
                {nbNotices.slice(0, 3).map((n, i) => (
                  <AttentionRow
                    key={`notice-${n.id || i}`}
                    to="/troubleshoot"
                    danger
                    icon={<AlertTriangle size={15} className="text-red-500" />}
                    title={`${n.event}${n.peerName ? `, ${n.peerName}` : ''}`}
                    detail={n.message || 'Reported by NetBird'}
                    badge={<Badge variant="red">{n.kind === 'routing' ? 'Routing' : 'Integration'}</Badge>}
                    trailing={isAdmin && n.id ? (
                      <button
                        type="button"
                        title="Ignore - hide this notice for everyone"
                        aria-label="Ignore this notice"
                        onClick={() => dismissNotice.mutate(n.id)}
                        className="relative z-10 shrink-0 text-nb-gray-400 hover:text-red-500 transition-colors"
                      >
                        <X size={14} />
                      </button>
                    ) : undefined}
                  />
                ))}
                {failedAutomations.map((a) => (
                  <AttentionRow
                    key={a.id}
                    to="/automation"
                    danger
                    icon={<Workflow size={15} className="text-red-500" />}
                    title={`Automation "${a.name}" failed`}
                    detail={a.lastError || undefined}
                  />
                ))}
              </div>
            )}
          </HomePanel>

          <HomePanel
            title="Recent Changes"
            description="The latest changes made through this app."
            action={<SeeAll to="/events/app-changes" />}
            testId="home-changes"
          >
            {!audit.length ? (
              <EmptyLine>No changes recorded yet.</EmptyLine>
            ) : (
              <div className="pt-2 [&>*:last-child]:pb-0">
                {audit.map((ev) => <RecentChange key={ev.id} ev={ev} netName={netName} />)}
              </div>
            )}
          </HomePanel>
        </div>

        {dedicatedClusters.length > 0 && (
          <HomePanel title="Reverse Proxy" description="Your own proxy clusters." testId="home-proxy">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {dedicatedClusters.map((c) => (
                <div key={c.id} className="rounded-md border border-nb-gray-900 bg-nb-gray-930/40 px-3 py-2.5 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={cn('h-2 w-2 rounded-full shrink-0', c.online ? 'bg-green-500' : 'bg-red-500')} />
                    <span className="min-w-0 flex-1 text-sm text-nb-gray-100 truncate">{c.address}</span>
                    <Badge variant={c.online ? 'green' : 'red'}>{c.online ? 'Online' : 'Offline'}</Badge>
                  </div>
                  <div className="mt-1 ml-4 text-xs text-nb-gray-400">
                    {plural(c.connectedProxies, 'proxy', 'proxies')} connected, {plural(c.services, 'service')}
                  </div>
                </div>
              ))}
            </div>
          </HomePanel>
        )}

        <TrafficPanel title="Traffic in the Last 24 Hours" />
      </div>
    </>
  );
}

const REQUEST_BADGE: Record<string, 'green' | 'gray' | 'red' | 'netbird'> = {
  pending: 'netbird', approved: 'green', denied: 'red', cancelled: 'gray', expired: 'gray',
};

function PersonalHome() {
  const inTenant = !!getTenantMode();
  const { tenantAdmin } = useViewer();
  const peersQuery = usePeers();
  const peers = peersQuery.data || [];
  const myRequests = useMyAccessRequests(!inTenant).data || [];
  const hourly = useHourlyStats(24).data || [];
  const ingestion = useIngestionAttention(tenantAdmin);

  const online = peers.filter((p) => p.connected).length;
  const myPending = myRequests.filter((r) => r.status === 'pending').length;
  const noPeers = peersQuery.isSuccess && peers.length === 0;

  return (
    <>
      <HomeHeader
        title="My Overview"
        description="Your devices, your access requests and your recent traffic."
        actions={<Link to="/request-access" className={linkButton('primary')}><KeyRound size={16} /> Request Access</Link>}
      />

      <div className="p-default pb-10 flex flex-col gap-6">
        {ingestion.count > 0 && (
          <div className="flex flex-col gap-2.5">
            <IngestionRows attention={ingestion} />
          </div>
        )}

        {noPeers ? (
          <div className="rounded-lg border border-nb-gray-900 overflow-hidden" data-testid="home-get-started">
            <NoPeersGettingStarted showBackground={true} />
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4" data-testid="home-stats">
            <StatTile
              icon={<MonitorSmartphone size={16} />}
              label="My Devices"
              value={<>{online}<span className="text-base text-nb-gray-400"> / {peers.length}</span></>}
              sub="Online now"
              to="/peers"
            />
            {!inTenant && <StatTile icon={<Inbox size={16} />} label="Pending Requests" value={myPending} to="/request-access" />}
            <StatTile
              icon={<ActivityLucide size={16} />}
              label="Events in 24 Hours"
              value={hourly.reduce((sum, d) => sum + d.count, 0).toLocaleString()}
              to={TRAFFIC_LAST_24H_PATH}
            />
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 items-start gap-6">
          {!noPeers && (
            <HomePanel title="My Devices" action={<SeeAll to="/peers" />} testId="home-devices">
              <div className="flex flex-col divide-y divide-nb-gray-900">
                {peers.slice(0, 5).map((p) => (
                  <Link key={p.id} to={`/peers/${encodeURIComponent(p.id)}`} className="group flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                    <span className={cn('h-2 w-2 rounded-full shrink-0', p.connected ? 'bg-green-500' : 'bg-nb-gray-500')} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm text-nb-gray-100 truncate group-hover:text-netbird transition-colors">{p.name || p.dns_label || p.id}</span>
                      <span className="block font-mono text-xs text-nb-gray-400 truncate">{p.ip}</span>
                    </span>
                    <span className="shrink-0 text-xs text-nb-gray-400 whitespace-nowrap">{p.connected ? 'Online' : formatMaybeDate(p.last_seen)}</span>
                  </Link>
                ))}
              </div>
            </HomePanel>
          )}

          {!inTenant && (
            <HomePanel title="My Requests" action={<SeeAll to="/request-access" />} testId="home-requests">
              {!myRequests.length ? (
                <EmptyLine>You haven't requested access yet.</EmptyLine>
              ) : (
                <div className="flex flex-col divide-y divide-nb-gray-900">
                  {myRequests.slice(0, 5).map((r) => (
                    <div key={r.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0 min-w-0">
                      <span className="min-w-0 flex-1 text-sm text-nb-gray-100 truncate">
                        {r.targets.map((t) => t.name || t.id).join(', ')}
                      </span>
                      <span className="shrink-0 text-xs text-nb-gray-400 whitespace-nowrap">{formatMaybeDate(r.createdAt)}</span>
                      <Badge variant={REQUEST_BADGE[r.status] || 'gray'}>{ucLabel(r.status)}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </HomePanel>
          )}
        </div>

        <TrafficPanel title="My Traffic in the Last 24 Hours" />
      </div>
    </>
  );
}

export const PROXY_SERVICES_PATH = '/reverse-proxy/services';

const LEGACY_TABS = new Map([
  ['services', PROXY_SERVICES_PATH],
  ['infra', '/reverse-proxy/clusters'],
  ['logs', '/reverse-proxy/logs'],
]);

export function legacyProxyPath(tab: string | null): string {
  return (tab && LEGACY_TABS.get(tab)) || PROXY_SERVICES_PATH;
}

export interface ProxyLogFilters {
  status: string; method: string; userId: string; location: string; from?: string; to?: string;
  serviceId?: string; serviceEmpty?: boolean; userEmpty?: boolean;
}
export function proxyLogParams(search: string, f: ProxyLogFilters): Record<string, string> {
  return {
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(f.status !== 'all' ? { status: f.status } : {}),
    ...(f.method !== 'all' ? { method: f.method } : {}),
    ...(f.userId ? { user_id: f.userId } : {}),
    ...(f.userEmpty ? { user_empty: '1' } : {}),
    ...(f.serviceId ? { service_id: f.serviceId } : {}),
    ...(f.serviceEmpty ? { service_empty: '1' } : {}),
    ...(f.location.trim() ? { location: f.location.trim() } : {}),
    ...(f.from ? { from: f.from } : {}),
    ...(f.to ? { to: f.to } : {}),
  };
}
export interface ProxyLogPair {
  serviceId: string;
  userId: string;
}

export function pairLogFilters(base: ProxyLogFilters, pair: ProxyLogPair): ProxyLogFilters {
  return {
    ...base,
    serviceId: pair.serviceId || undefined,
    serviceEmpty: !pair.serviceId,
    userId: pair.userId || '',
    userEmpty: !pair.userId,
  };
}

export function lastPageIndex(totalRows: number, pageSize: number): number {
  return Math.max(0, Math.ceil(totalRows / Math.max(1, pageSize)) - 1);
}

export function clampPageIndex(pageIndex: number, totalRows: number, pageSize: number): number {
  return Math.min(Math.max(0, pageIndex), lastPageIndex(totalRows, pageSize));
}

export const PAIR_EXPANSION_LIMIT = 200;

export function nextPairLimit(limit: number): number {
  return Math.min(limit + 10, PAIR_EXPANSION_LIMIT);
}

export interface ServiceLike {
  id: string;
  name: string;
  domain: string;
  enabled: boolean;
  status: string;
  cluster: string;
  targetList?: string[];
}

export type ServiceStatusTone = 'gray' | 'orange' | 'red' | 'green';

export function serviceStatus(s: Pick<ServiceLike, 'enabled' | 'status'>): { label: string; tone: ServiceStatusTone } {
  const st = String(s.status || '').toLowerCase();
  if (s.enabled === false) return { label: 'Disabled', tone: 'gray' };
  if (st === 'certificate_pending') return { label: 'Issuing Certificate…', tone: 'orange' };
  if (st === 'pending') return { label: 'Setting Up Service…', tone: 'orange' };
  if (st === 'tunnel_not_created') return { label: 'Tunnel Not Created', tone: 'red' };
  if (st === 'error' || st === 'certificate_failed') return { label: 'Error', tone: 'red' };
  return { label: 'Active', tone: 'green' };
}

export function serviceMatches(s: ServiceLike, query: string): boolean {
  const q = query.toLowerCase().trim();
  if (!q) return true;
  return [s.name, s.domain, s.cluster, s.id, ...(s.targetList || [])]
    .some((v) => (v || '').toLowerCase().includes(q));
}

export interface ConfirmText {
  title: string;
  message: string;
  confirmText: string;
  danger: boolean;
}

const serviceLabel = (s: Pick<ServiceLike, 'domain' | 'name'>) => `"${s.domain || s.name}"`;

export function toggleServiceConfirm(s: Pick<ServiceLike, 'domain' | 'name' | 'enabled'>): ConfirmText {
  if (s.enabled === false) {
    return {
      title: 'Enable Service?',
      message: `${serviceLabel(s)} starts serving again. The network resources it targets are enabled too.`,
      confirmText: 'Enable',
      danger: false,
    };
  }
  return {
    title: 'Disable Service?',
    message: `${serviceLabel(s)} stops serving right away. The network resources it targets are disabled too, unless another enabled service still uses them.`,
    confirmText: 'Disable',
    danger: true,
  };
}

export function deleteServiceConfirm(s: Pick<ServiceLike, 'domain' | 'name'>): ConfirmText {
  return {
    title: 'Delete Service?',
    message: `${serviceLabel(s)} stops serving right away and is removed from NetBird. The network resources it targets are deleted too, unless another service still uses them. This can't be undone.`,
    confirmText: 'Delete',
    danger: true,
  };
}

export function enabledChangeConfirm(
  stored: Pick<ServiceLike, 'domain' | 'name'>,
  patch: { enabled?: boolean },
): ConfirmText | null {
  return patch.enabled === undefined ? null : toggleServiceConfirm({ ...stored, enabled: !patch.enabled });
}

export type ResourceSyncAction = 'delete' | 'enable' | 'disable';

const SYNC_WORDS: Record<ResourceSyncAction, { title: string; past: string; next: string }> = {
  delete: { title: 'Service Deleted', past: 'deleted', next: 'Delete them in Networks.' },
  enable: { title: 'Service Enabled', past: 'enabled', next: 'Check them in Networks.' },
  disable: { title: 'Service Disabled', past: 'disabled', next: 'Check them in Networks.' },
};

export function leftoverResourcesNotice(
  failedResources: string[] | undefined,
  action: ResourceSyncAction = 'delete',
): ConfirmText | null {
  if (!failedResources || !failedResources.length) return null;
  const w = SYNC_WORDS[action];
  return {
    title: w.title,
    message: `The service was ${w.past}, but these network resources couldn't be ${w.past}: ${failedResources.join(', ')}. ${w.next}`,
    confirmText: 'OK',
    danger: false,
  };
}

export function toggleResultNotice(
  patch: { enabled?: boolean },
  result: { failedResources?: string[] } | undefined,
): ConfirmText | null {
  if (patch.enabled === undefined) return null;
  return leftoverResourcesNotice(result?.failedResources, patch.enabled ? 'enable' : 'disable');
}

export interface LogColumnFilter {
  id: string;
  value: unknown;
}

export interface LogServiceFilter {
  id: string;
  name: string;
}

export const LOG_FILTER = {
  status: 'status_filter',
  method: 'method',
  user: 'user',
  location: 'location_ip',
  service: 'service',
} as const;

export const ANONYMOUS_USER = '(anonymous)';

function filterValue(filters: LogColumnFilter[], id: string): unknown {
  return filters.find((f) => f.id === id)?.value;
}

export function logFiltersFromColumns(
  filters: LogColumnFilter[],
  location: string,
  range?: { from?: string; to?: string },
): ProxyLogFilters {
  const str = (id: string) => {
    const v = filterValue(filters, id);
    return typeof v === 'string' ? v : '';
  };
  const service = filterValue(filters, LOG_FILTER.service) as LogServiceFilter | undefined;
  const user = str(LOG_FILTER.user);
  return {
    status: str(LOG_FILTER.status) || 'all',
    method: str(LOG_FILTER.method) || 'all',
    userId: user === ANONYMOUS_USER ? '' : user,
    userEmpty: user === ANONYMOUS_USER || undefined,
    location,
    serviceId: service?.id || undefined,
    serviceEmpty: service ? !service.id || undefined : undefined,
    from: range?.from,
    to: range?.to,
  };
}

export function pairColumnFilters(
  filters: LogColumnFilter[],
  pair: { serviceId: string; serviceName: string; userId: string },
): LogColumnFilter[] {
  const rest = filters.filter((f) => f.id !== LOG_FILTER.service && f.id !== LOG_FILTER.user);
  return [
    ...rest,
    { id: LOG_FILTER.service, value: { id: pair.serviceId, name: pair.serviceName } satisfies LogServiceFilter },
    { id: LOG_FILTER.user, value: pair.userId || ANONYMOUS_USER },
  ];
}

export interface LogFilterState {
  summary: LogColumnFilter[];
  pair: LogColumnFilter[] | null;
}

export const NO_LOG_FILTERS: LogFilterState = { summary: [], pair: null };

type LogsViewName = 'summary' | 'detailed';

export function viewLogFilters(state: LogFilterState, view: LogsViewName): LogColumnFilter[] {
  return view === 'detailed' && state.pair ? state.pair : state.summary;
}

export function changeLogFilters(state: LogFilterState, view: LogsViewName, filters: LogColumnFilter[]): LogFilterState {
  return view === 'detailed' && state.pair ? { ...state, pair: filters } : { ...state, summary: filters };
}

export function openLogPair(
  state: LogFilterState,
  pair: { serviceId: string; serviceName: string; userId: string },
): LogFilterState {
  return { summary: state.summary, pair: pairColumnFilters(state.summary, pair) };
}

export function closeLogPair(state: LogFilterState): LogFilterState {
  return { summary: state.summary, pair: null };
}

export type ProxyPageState = 'loading' | 'unavailable' | 'unreachable' | 'ready';

export interface ProxyStatusQuery {
  isPending: boolean;
  isError: boolean;
  data?: { available: boolean; readError?: boolean };
}

export function proxyPageState(status: ProxyStatusQuery): ProxyPageState {
  if (status.isPending) return 'loading';
  if (status.isError || !status.data || status.data.readError) return 'unreachable';
  if (!status.data.available) return 'unavailable';
  return 'ready';
}

export type NetworkRoutersState = 'none' | 'loading' | 'failed' | 'listed';

export interface NetworkRoutersRead {
  isFetchedAfterMount: boolean;
  fetchStatus: 'fetching' | 'paused' | 'idle';
  isSuccess: boolean;
  data?: { routersListed?: boolean };
}

export function networkRoutersState(networkListed: boolean, read: NetworkRoutersRead): NetworkRoutersState {
  if (!networkListed) return 'none';
  if (!read.isFetchedAfterMount || read.fetchStatus !== 'idle') return 'loading';
  return read.isSuccess && read.data && read.data.routersListed !== false ? 'listed' : 'failed';
}

import type { LogEvent, TrafficSummaryRow, UserRef } from './types.ts';
import type { LogParams } from './queries.ts';
import type {
  TrafficEvent,
  TrafficEventDirection,
  TrafficEventMachine,
  TrafficEventMachineType,
  TrafficEventType,
} from '../netbird-dashboard/cloud/traffic-events/interfaces/TrafficEvent.ts';
import { parseAddressPort } from '../netbird-dashboard/cloud/traffic-events/utils/parseAddress.ts';
import { formatUserId } from './logfmt.ts';
import { nextPairLimit, PAIR_EXPANSION_LIMIT } from './proxyPages.ts';

export { nextPairLimit, PAIR_EXPANSION_LIMIT };

export type TrafficRow = TrafficEvent & {
  id: string;
  rows: LogEvent[];
  reporterName: string;
  parentId?: string;
};

export type TrafficFlow = TrafficRow & { subRows: TrafficRow[] };

export type TrafficTableRow = TrafficRow & { subRows?: TrafficRow[] };

export const RESOURCE_MACHINE_TYPES = new Set(['HOST_RESOURCE', 'DOMAIN_RESOURCE', 'SUBNET_RESOURCE']);

const text = (v: unknown) => (v === undefined || v === null ? '' : String(v));
const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const time = (v: unknown) => {
  const t = Date.parse(text(v));
  return Number.isNaN(t) ? 0 : t;
};

export function splitAddress(address?: string): { host: string; port?: string } {
  const { ip, port } = parseAddressPort(address);
  return port === undefined ? { host: ip } : { host: ip, port };
}

export function addressPort(address?: string): string | undefined {
  return splitAddress(address).port;
}

function machine(row: LogEvent, side: 'source' | 'destination'): TrafficEventMachine {
  const name = text(row[`${side}_name`]) || text(row[`${side}_dns_label`]);
  return {
    id: text(row[`${side}_id`]),
    name,
    os: text(row[`${side}_os`]),
    type: (text(row[`${side}_type`]) || 'UNKNOWN') as TrafficEventMachineType,
    address: text(row[`${side}_addr`]),
    dns_label: text(row[`${side}_dns_label`]),
    geo_location: {
      city_name: text(row[`${side}_geo_city`]),
      country_code: text(row[`${side}_geo_country`]),
    },
  };
}

export function trafficUser(userId: string, users: Record<string, UserRef>) {
  if (!userId) return { id: '', name: '', email: '' };
  const ref = users[userId];
  return { id: userId, name: ref?.display_name || formatUserId(userId), email: ref?.email || '' };
}

function trafficRow(id: string, rows: LogEvent[], users: Record<string, UserRef>, parentId?: string): TrafficRow {
  const head = rows[0];
  const userId = text(head.user_id);
  return {
    id,
    parentId,
    rows,
    reporterName: text(head.reporter_name),
    flow_id: text(head.flow_id),
    reporter_id: text(head.reporter_id),
    source: machine(head, 'source'),
    destination: machine(head, 'destination'),
    user: trafficUser(userId, users),
    policy: { id: text(head.policy_id), name: text(head.policy_name) },
    icmp: { type: num(head.icmp_type), code: num(head.icmp_code) } as TrafficEvent['icmp'],
    protocol: num(head.protocol) as TrafficEvent['protocol'],
    direction: (text(head.direction) || 'DIRECTION_UNKNOWN') as TrafficEventDirection,
    rx_bytes: rows.reduce((s, r) => s + num(r.rx_bytes), 0),
    tx_bytes: rows.reduce((s, r) => s + num(r.tx_bytes), 0),
    rx_packets: rows.reduce((s, r) => s + num(r.rx_packets), 0),
    tx_packets: rows.reduce((s, r) => s + num(r.tx_packets), 0),
    events: rows.map((r) => ({ type: (text(r.message) || 'TYPE_UNKNOWN') as TrafficEventType, timestamp: text(r.timestamp) })),
  };
}

export function flowKey(row: LogEvent, index: number): string {
  const flowId = text(row.flow_id);
  if (flowId) return `flow:${flowId}`;
  return `row:${text(row.id) || `#${index}`}`;
}

export function flowsFromEvents(events: LogEvent[], users: Record<string, UserRef> = {}): TrafficFlow[] {
  const groups = new Map<string, LogEvent[]>();
  events.forEach((row, index) => {
    const key = flowKey(row, index);
    const list = groups.get(key);
    if (list) list.push(row);
    else groups.set(key, [row]);
  });
  return [...groups.entries()].map(([key, group]) => {
    const rows = group
      .map((row, index) => ({ row, index }))
      .sort((a, b) => time(b.row.timestamp) - time(a.row.timestamp) || a.index - b.index)
      .map(({ row }) => row);
    const flow = trafficRow(key, rows, users);
    const subRows = rows.length >= 2
      ? rows.map((row, index) => trafficRow(`event:${text(row.id) || `${key}#${index}`}`, [row], users, key))
      : [];
    return { ...flow, subRows };
  });
}

export function visibleTrafficRows(flows: TrafficFlow[], expanded: ReadonlySet<string>): TrafficTableRow[] {
  return flows.flatMap((flow) => (expanded.has(flow.id) && flow.subRows.length ? [flow, ...flow.subRows] : [flow]));
}

export function toggleExpanded(expanded: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(expanded);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

export function flowHead(row: TrafficRow): { row: LogEvent | undefined; type: string; timestamp: string } {
  const latest = row.events[0];
  return { row: row.rows[0], type: latest?.type ?? 'TYPE_UNKNOWN', timestamp: latest?.timestamp ?? '' };
}

export function flowEventCount(row: TrafficRow): number {
  return row.rows.length >= 2 ? row.rows.length : 0;
}

export type TrafficKind = 'p2p' | 'routed' | 'unknown';

type Classifiable = Pick<TrafficEvent, 'reporter_id' | 'source' | 'destination'>;

export function trafficKind(event: Classifiable): TrafficKind {
  const reporter = event.reporter_id;
  if (reporter && (reporter === event.source.id || reporter === event.destination.id)) return 'p2p';
  const destinationType: string = event.destination.type;
  if (destinationType === 'PEER') return 'p2p';
  if (RESOURCE_MACHINE_TYPES.has(destinationType) || destinationType === 'ROUTE') return 'routed';
  return 'unknown';
}

export function hasKnownDirection(direction: string): boolean {
  return direction === 'INGRESS' || direction === 'EGRESS';
}

export function describesNeutrally(event: Classifiable & Pick<TrafficEvent, 'direction'>): boolean {
  return !hasKnownDirection(event.direction) || trafficKind(event) === 'unknown';
}

const NEUTRAL_VERBS: Record<string, string> = {
  TYPE_START: 'requested connection to',
  TYPE_END: 'stopped connection to',
  TYPE_DROP: 'was blocked connecting to',
};

export function neutralTrafficVerb(type: string): string {
  return NEUTRAL_VERBS[type] ?? 'connection to';
}

function isRoutedRow(row: TrafficRow): boolean {
  return RESOURCE_MACHINE_TYPES.has(row.destination.type);
}

export function routerOf(row: TrafficRow): { name: string; email: string; peerId: string } | null {
  if (!isRoutedRow(row) || row.source.type === ('BROWSER_GATEWAY' as TrafficEventMachineType)) return null;
  const name = row.reporterName;
  const email = row.user.email;
  if (!name && !email) return null;
  return { name, email, peerId: row.reporter_id };
}

export function machinePeerLink(m: TrafficEventMachine): string | undefined {
  if (!m.id || RESOURCE_MACHINE_TYPES.has(m.type)) return undefined;
  return `/peers/${encodeURIComponent(m.id)}`;
}

export type TrafficView = 'summary' | 'detailed';
export const TRAFFIC_VIEW_KEY = 'nb_traffic_view';

export function readTrafficView(stored: string | null | undefined): TrafficView {
  return stored === 'detailed' ? 'detailed' : 'summary';
}

export type TrafficType = 'All' | 'P2P' | 'Routed' | 'Proxy';

export interface TrafficPair {
  source: string;
  destination: string;
  label: string;
}

export interface TrafficFilters {
  search: string;
  type: TrafficType;
  protocol: string;
  source: string;
  destination: string;
  user: string;
  pair: TrafficPair | null;
}

export const NO_TRAFFIC_FILTERS: TrafficFilters = {
  search: '', type: 'All', protocol: '', source: '', destination: '', user: '', pair: null,
};

export function hasTrafficFilters(f: TrafficFilters): boolean {
  return !!f.search || f.type !== 'All' || !!f.protocol || !!f.source || !!f.destination || !!f.user || !!f.pair;
}

export function summaryNames(row: TrafficSummaryRow) {
  return {
    source: row.sourceLabel || row.sourceName || row.sourceHost || 'Unknown',
    destination: row.destinationLabel || row.destinationName || row.destinationDns || row.destinationHost || 'Unknown',
  };
}

export function pairOfSummaryRow(row: TrafficSummaryRow): TrafficPair {
  const names = summaryNames(row);
  return { source: row.pairSource, destination: row.pairDestination, label: `${names.source} → ${names.destination}` };
}

export function summaryRowId(row: TrafficSummaryRow): string {
  return JSON.stringify([row.pairSource, row.pairDestination]);
}

export function pairParams(pair: TrafficPair | null): Pick<LogParams, 'pair_source' | 'pair_destination'> {
  return pair ? { pair_source: pair.source, pair_destination: pair.destination } : {};
}

export interface TrafficRange {
  from?: string;
  to?: string;
}

export function trafficParams(f: TrafficFilters, range: TrafficRange): LogParams {
  return {
    search: f.search || undefined,
    source: f.source || undefined,
    destination: f.destination || undefined,
    type: f.type !== 'All' ? f.type : undefined,
    protocol: f.protocol || undefined,
    user: f.user || undefined,
    from: range.from,
    to: range.to,
    ...pairParams(f.pair),
  };
}

export interface TrafficSort {
  id: string;
  desc: boolean;
}

export const DETAILED_DEFAULT_SORT: TrafficSort[] = [{ id: 'time', desc: true }];
export const SUMMARY_DEFAULT_SORT: TrafficSort[] = [{ id: 'lastSeen', desc: true }];
export const DETAILED_SORT_KEYS = ['time', 'source', 'protocol', 'destination'] as const;
export const SUMMARY_SORT_KEYS = ['source', 'destination', 'connections', 'tx', 'lastSeen'] as const;

export function sortParams(sorting: TrafficSort[], allowed: readonly string[]): Pick<LogParams, 'sort' | 'dir'> {
  const s = sorting[0];
  if (!s || !allowed.includes(s.id)) return {};
  return { sort: s.id, dir: s.desc ? 'desc' : 'asc' };
}

export const PAIR_EXPANSION_START = 5;

export function pairExpansionParams(base: LogParams, pair: TrafficPair, limit: number): LogParams {
  const scoped: LogParams = { ...base, ...pairParams(pair), summary_scope: '1', page: 1, per_page: limit };
  delete scoped.sort;
  delete scoped.dir;
  return scoped;
}

export function pairExpansionFooter(shown: number, total: number, limit: number) {
  return {
    text: `Showing ${Math.min(shown, total)} of ${total} connections`,
    loadMore: shown < total && limit < PAIR_EXPANSION_LIMIT,
  };
}

export const TRAFFIC_FILTER = {
  user: 'user',
  protocol: 'protocol',
  source: 'source',
  destination: 'destination',
  pair: 'pair',
} as const;

export interface TrafficColumnFilter {
  id: string;
  value: unknown;
}

export function trafficColumnFilters(f: TrafficFilters): TrafficColumnFilter[] {
  const out: TrafficColumnFilter[] = [];
  if (f.user) out.push({ id: TRAFFIC_FILTER.user, value: f.user });
  if (f.protocol) out.push({ id: TRAFFIC_FILTER.protocol, value: f.protocol });
  if (f.source) out.push({ id: TRAFFIC_FILTER.source, value: f.source });
  if (f.destination) out.push({ id: TRAFFIC_FILTER.destination, value: f.destination });
  if (f.pair) out.push({ id: TRAFFIC_FILTER.pair, value: f.pair });
  return out;
}

export function applyTrafficColumnFilters(f: TrafficFilters, filters: TrafficColumnFilter[]): TrafficFilters {
  const value = (id: string) => filters.find((c) => c.id === id)?.value;
  const str = (id: string) => {
    const v = value(id);
    return typeof v === 'string' ? v : '';
  };
  const pair = value(TRAFFIC_FILTER.pair) as TrafficPair | undefined;
  return {
    ...f,
    user: str(TRAFFIC_FILTER.user),
    protocol: str(TRAFFIC_FILTER.protocol),
    source: str(TRAFFIC_FILTER.source),
    destination: str(TRAFFIC_FILTER.destination),
    pair: pair && pair.source && pair.destination ? pair : null,
  };
}

export const PROTOCOL_OPTIONS = [
  { value: '6', label: 'TCP' },
  { value: '17', label: 'UDP' },
  { value: '1', label: 'ICMP' },
];

export function errorStatus(error: unknown): number | undefined {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === 'number' ? status : undefined;
}

export function loadErrorText(error: unknown, noun = 'events'): string {
  const message = error instanceof Error ? error.message.trim() : '';
  return message ? `Could not load ${noun}. ${message}` : `Could not load ${noun}.`;
}

function geoOf(geo: string | undefined) {
  const [country = '', ...city] = (geo || '').split(', ');
  return /^[A-Za-z]{2}$/.test(country)
    ? { country_code: country, city_name: city.join(', ') }
    : { country_code: '', city_name: geo || '' };
}

export function summaryTrafficRow(r: TrafficSummaryRow, users: Record<string, UserRef> = {}): TrafficRow {
  const { source: sourceName, destination: destinationName } = summaryNames(r);
  return {
    id: summaryRowId(r),
    rows: [],
    reporterName: '',
    flow_id: '',
    reporter_id: '',
    source: {
      id: r.sourceId || '',
      name: sourceName,
      os: '',
      type: (r.sourceType || 'PEER') as TrafficEventMachineType,
      address: r.sourceHost || '',
      dns_label: r.sourceDns || '',
      geo_location: geoOf(r.sourceGeo),
    },
    destination: {
      id: r.destinationType === 'PEER' ? r.destinationId || '' : '',
      name: destinationName,
      os: '',
      type: (r.destinationType || 'UNKNOWN') as TrafficEventMachineType,
      address: r.destinationHost || '',
      dns_label: r.destinationDns || '',
      geo_location: geoOf(r.destinationGeo),
    },
    user: trafficUser(r.userId, users),
    policy: { id: '', name: '' },
    icmp: { type: 0, code: 0 } as TrafficEvent['icmp'],
    protocol: 0 as TrafficEvent['protocol'],
    direction: 'DIRECTION_UNKNOWN' as TrafficEventDirection,
    rx_bytes: num(r.rx),
    tx_bytes: num(r.tx),
    rx_packets: 0,
    tx_packets: 0,
    events: [],
  };
}

export const SUMMARY_PROTOCOLS: Record<number, string> = { 1: 'ICMP', 6: 'TCP', 17: 'UDP' };

export function summaryPorts(r: TrafficSummaryRow, shown = 4) {
  return {
    protocols: r.protocols.map((p) => SUMMARY_PROTOCOLS[p]).filter(Boolean),
    ports: r.ports.slice(0, shown),
    more: Math.max(0, r.ports.length - shown),
  };
}

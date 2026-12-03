import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { LogEvent, TrafficSummaryRow } from '../src/lib/types.ts';
import {
  addressPort,
  applyTrafficColumnFilters,
  describesNeutrally,
  flowEventCount,
  flowHead,
  flowsFromEvents,
  hasKnownDirection,
  hasTrafficFilters,
  machinePeerLink,
  neutralTrafficVerb,
  NO_TRAFFIC_FILTERS,
  nextPairLimit,
  PAIR_EXPANSION_LIMIT,
  pairExpansionFooter,
  pairExpansionParams,
  pairOfSummaryRow,
  readTrafficView,
  routerOf,
  sortParams,
  splitAddress,
  summaryPorts,
  summaryRowId,
  summaryTrafficRow,
  toggleExpanded,
  trafficColumnFilters,
  trafficKind,
  trafficParams,
  visibleTrafficRows,
  DETAILED_SORT_KEYS,
  SUMMARY_SORT_KEYS,
} from '../src/lib/trafficEvents.ts';
import { getPortServiceName } from '../src/lib/logfmt.ts';

const peerRow = (over: Partial<LogEvent>): LogEvent => ({
  id: '1',
  flow_id: 'f-1',
  timestamp: '2026-12-03T10:00:00.000Z',
  message: 'TYPE_START',
  direction: 'EGRESS',
  protocol: 6,
  source_id: 'peer-a',
  source_type: 'PEER',
  source_name: 'laptop',
  source_addr: '100.64.0.1:51000',
  source_geo_country: 'IL',
  source_geo_city: 'Tel Aviv',
  destination_id: 'peer-b',
  destination_type: 'PEER',
  destination_name: 'server',
  destination_addr: '100.64.0.2:22',
  rx_bytes: 0,
  tx_bytes: 0,
  reporter_id: 'peer-a',
  reporter_name: 'laptop',
  user_id: 'u-1',
  ...over,
});

const users = { 'u-1': { display_name: 'Dana Levi', email: 'dana@example.com' } };

test('a START and END flow becomes one flow with bytes summed and both rows kept, newest first', () => {
  const rows = [
    peerRow({ id: '2', message: 'TYPE_END', timestamp: '2026-12-03T10:05:00.000Z', rx_bytes: '1200', tx_bytes: 300 }),
    peerRow({ id: '1', message: 'TYPE_START' }),
  ];
  const [flow, ...rest] = flowsFromEvents(rows, users);
  assert.equal(rest.length, 0);
  assert.equal(flow.id, 'flow:f-1');
  assert.equal(flow.rx_bytes, 1200);
  assert.equal(flow.tx_bytes, 300);
  assert.deepEqual(flow.events.map((e) => e.type), ['TYPE_END', 'TYPE_START']);
  assert.deepEqual(flow.rows.map((r) => r.id), ['2', '1']);
  assert.deepEqual(flow.subRows.map((r) => r.id), ['event:2', 'event:1']);
  assert.equal(flow.subRows[0].rx_bytes, 1200);
  assert.equal(flow.subRows[1].rx_bytes, 0);
  assert.equal(flow.subRows[1].parentId, 'flow:f-1');
});

test('a flow head shows its latest row: START then END gives an END head with the END time and raw row', () => {
  const rows = [
    peerRow({ id: '1', message: 'TYPE_START', timestamp: '2026-12-03T10:00:00.000Z' }),
    peerRow({ id: '2', message: 'TYPE_END', timestamp: '2026-12-03T10:05:00.000Z' }),
  ];
  const [flow] = flowsFromEvents(rows, users);
  const head = flowHead(flow);
  assert.equal(head.type, 'TYPE_END');
  assert.equal(head.timestamp, '2026-12-03T10:05:00.000Z');
  assert.equal(head.row?.id, '2');
  assert.equal(flow.rows[0], head.row);
  assert.equal(flowEventCount(flow), 2);
  assert.equal(flowEventCount(flow.subRows[0]), 0);
  assert.equal(flowHead(flow.subRows[1]).type, 'TYPE_START');
  const [solo] = flowsFromEvents([peerRow({ flow_id: '' })]);
  assert.equal(flowEventCount(solo), 0);
  assert.equal(flowHead(solo).type, 'TYPE_START');
});

test('traffic is P2P only when a non-empty reporter is one of the two ends', () => {
  const [p2p] = flowsFromEvents([peerRow({})]);
  assert.equal(trafficKind(p2p), 'p2p');
  const [blank] = flowsFromEvents([peerRow({ reporter_id: '', source_id: '', destination_id: '', destination_type: 'UNKNOWN' })]);
  assert.equal(trafficKind(blank), 'unknown');
  assert.ok(describesNeutrally(blank));
  const [peerDestination] = flowsFromEvents([peerRow({ reporter_id: '', source_id: '' })]);
  assert.equal(trafficKind(peerDestination), 'p2p');
  const [routed] = flowsFromEvents([peerRow({ reporter_id: 'router', destination_id: 'res-1', destination_type: 'HOST_RESOURCE' })]);
  assert.equal(trafficKind(routed), 'routed');
  const [unreported] = flowsFromEvents([peerRow({ reporter_id: '', source_id: '', destination_id: '', destination_type: 'DOMAIN_RESOURCE' })]);
  assert.equal(trafficKind(unreported), 'routed');
  const [otherReporter] = flowsFromEvents([peerRow({ reporter_id: 'router', destination_type: 'UNKNOWN' })]);
  assert.equal(trafficKind(otherReporter), 'unknown');
});

test('a missing direction gives a neutral sentence that keeps source and destination', () => {
  const [missing] = flowsFromEvents([peerRow({ direction: '' })]);
  assert.equal(missing.direction, 'DIRECTION_UNKNOWN');
  assert.equal(hasKnownDirection(missing.direction), false);
  assert.ok(describesNeutrally(missing));
  const [known] = flowsFromEvents([peerRow({})]);
  assert.equal(describesNeutrally(known), false);
  assert.equal(neutralTrafficVerb('TYPE_START'), 'requested connection to');
  assert.equal(neutralTrafficVerb('TYPE_END'), 'stopped connection to');
  assert.equal(neutralTrafficVerb('TYPE_DROP'), 'was blocked connecting to');
  assert.equal(neutralTrafficVerb('TYPE_UNKNOWN'), 'connection to');
});

test('the flow keeps the source machine, geo, user and protocol from its rows', () => {
  const [flow] = flowsFromEvents([peerRow({})], users);
  assert.equal(flow.source.name, 'laptop');
  assert.equal(flow.source.type, 'PEER');
  assert.equal(flow.source.address, '100.64.0.1:51000');
  assert.deepEqual(flow.source.geo_location, { city_name: 'Tel Aviv', country_code: 'IL' });
  assert.equal(flow.source.os, '');
  assert.deepEqual(flow.user, { id: 'u-1', name: 'Dana Levi', email: 'dana@example.com' });
  assert.equal(flow.protocol, 6);
  assert.equal(flow.direction, 'EGRESS');
  assert.equal(flow.reporterName, 'laptop');
  assert.equal(machinePeerLink(flow.destination), '/peers/peer-b');
});

test('a user missing from the active account shows the formatted user id', () => {
  const [flow] = flowsFromEvents([peerRow({ user_id: 'u-other' })], { 'u-other': { display_name: '', email: '' } });
  assert.deepEqual(flow.user, { id: 'u-other', name: 'u-other', email: '' });
  const [none] = flowsFromEvents([peerRow({ user_id: '' })], users);
  assert.deepEqual(none.user, { id: '', name: '', email: '' });
});

test('a solo row is its own flow with no sub-rows, and rows without a flow id never merge', () => {
  const flows = flowsFromEvents([
    peerRow({ id: '7', flow_id: '' }),
    peerRow({ id: '8', flow_id: undefined }),
    peerRow({ id: '9', flow_id: 'f-9' }),
  ]);
  assert.deepEqual(flows.map((f) => f.id), ['row:7', 'row:8', 'flow:f-9']);
  assert.ok(flows.every((f) => f.subRows.length === 0));
});

test('flows keep the order the server returned them in', () => {
  const flows = flowsFromEvents([
    peerRow({ id: '1', flow_id: 'b', timestamp: '2026-12-03T09:00:00.000Z' }),
    peerRow({ id: '2', flow_id: 'a', timestamp: '2026-12-03T11:00:00.000Z' }),
    peerRow({ id: '3', flow_id: 'b', timestamp: '2026-12-03T09:30:00.000Z' }),
  ]);
  assert.deepEqual(flows.map((f) => f.id), ['flow:b', 'flow:a']);
  assert.deepEqual(flows[0].rows.map((r) => r.id), ['3', '1']);
});

test('a DROP flow keeps its type and has no bytes', () => {
  const [flow] = flowsFromEvents([peerRow({ id: '5', message: 'TYPE_DROP', rx_bytes: undefined, tx_bytes: null as unknown as number })]);
  assert.deepEqual(flow.events.map((e) => e.type), ['TYPE_DROP']);
  assert.equal(flow.rx_bytes, 0);
  assert.equal(flow.tx_bytes, 0);
});

test('a routed flow names its router and links to it; a P2P flow has no router', () => {
  const routed = flowsFromEvents([peerRow({ destination_id: 'res-1', destination_type: 'HOST_RESOURCE', reporter_id: 'router-1', reporter_name: 'gw-1' })], users)[0];
  assert.deepEqual(routerOf(routed), { name: 'gw-1', email: 'dana@example.com', peerId: 'router-1' });
  assert.equal(machinePeerLink(routed.destination), undefined);
  const p2p = flowsFromEvents([peerRow({})], users)[0];
  assert.equal(routerOf(p2p), null);
});

test('a Browser Gateway row is app recorded and never shows a router', () => {
  const row = peerRow({
    source_id: '', source_type: 'BROWSER_GATEWAY', source_name: 'Browser Gateway', destination_type: 'HOST_RESOURCE',
    reference: 'remote-access:rdp', reporter_name: 'gw-1',
  });
  const [flow] = flowsFromEvents([row], users);
  assert.equal(flow.source.type, 'BROWSER_GATEWAY');
  assert.equal(routerOf(flow), null);
  assert.equal(machinePeerLink(flow.source), undefined);
});

test('a Remote Browser row without a flow id stays a single row', () => {
  const [flow] = flowsFromEvents([peerRow({ id: 'w1', flow_id: '', reference: 'remote-access:web-connection', raw_json: { remoteAccess: { kind: 'gap', missed: 3 } } })]);
  assert.equal(flow.id, 'row:w1');
  assert.deepEqual(flow.rows[0].raw_json, { remoteAccess: { kind: 'gap', missed: 3 } });
});

test('ports split off only in unambiguous address forms', () => {
  assert.deepEqual(splitAddress('10.0.0.1:443'), { host: '10.0.0.1', port: '443' });
  assert.deepEqual(splitAddress('[fd00::1]:22'), { host: 'fd00::1', port: '22' });
  assert.deepEqual(splitAddress('fd00::1'), { host: 'fd00::1' });
  assert.deepEqual(splitAddress('fd00::1:22'), { host: 'fd00::1:22' });
  assert.deepEqual(splitAddress('db.internal:5432'), { host: 'db.internal', port: '5432' });
  assert.deepEqual(splitAddress('10.0.0.1'), { host: '10.0.0.1' });
  assert.deepEqual(splitAddress('host:http'), { host: 'host:http' });
  assert.deepEqual(splitAddress(''), { host: '' });
  assert.equal(addressPort(undefined), undefined);
});

test('the service label comes from the parsed port only', () => {
  assert.equal(getPortServiceName(addressPort('10.0.0.1:443')), 'HTTPS');
  assert.equal(getPortServiceName(addressPort('[fd00::1]:22')), 'SSH');
  assert.equal(getPortServiceName(addressPort('fd00::1:22')), '');
  assert.equal(getPortServiceName(addressPort('db.internal:5432')), 'PostgreSQL');
});

test('expansion is keyed by flow id and inserts sub-rows right after their flow', () => {
  const flows = flowsFromEvents([
    peerRow({ id: '1', flow_id: 'a' }),
    peerRow({ id: '2', flow_id: 'a', message: 'TYPE_END', timestamp: '2026-12-03T10:01:00.000Z' }),
    peerRow({ id: '3', flow_id: 'b' }),
  ]);
  const open = toggleExpanded(new Set(), 'flow:a');
  assert.deepEqual(visibleTrafficRows(flows, open).map((r) => r.id), ['flow:a', 'event:2', 'event:1', 'flow:b']);
  assert.deepEqual(visibleTrafficRows(flows, toggleExpanded(open, 'flow:a')).map((r) => r.id), ['flow:a', 'flow:b']);
  assert.deepEqual(visibleTrafficRows(flows, new Set(['flow:b'])).map((r) => r.id), ['flow:a', 'flow:b']);
});

const summaryRow = (over: Partial<TrafficSummaryRow> = {}): TrafficSummaryRow => ({
  sourceName: 'laptop', sourceId: 'peer-a', sourceDns: '', sourceHost: '100.64.0.1',
  destinationName: 'server', destinationId: 'peer-b', destinationDns: '', destinationType: 'PEER', destinationHost: '100.64.0.2',
  userId: '', sourceGeo: '', destinationGeo: '', connections: 3, eventCount: 6, rx: 1, tx: 2,
  firstSeen: '', lastSeen: '', ports: [], protocols: [6], pairSource: 'k:peer-a', pairDestination: 'k:peer-b',
  ...over,
});

test('a summary row gives its exact pair keys and a readable label', () => {
  const pair = pairOfSummaryRow(summaryRow({ sourceLabel: 'Laptop (Dana)' }));
  assert.deepEqual(pair, { source: 'k:peer-a', destination: 'k:peer-b', label: 'Laptop (Dana) → server' });
  assert.equal(summaryRowId(summaryRow()), '["k:peer-a","k:peer-b"]');
  assert.notEqual(summaryRowId(summaryRow({ pairDestination: 'n:' })), summaryRowId(summaryRow({ pairDestination: 'k:' })));
  assert.notEqual(
    summaryRowId(summaryRow({ pairSource: 'k:a|k:b', pairDestination: 'k:c' })),
    summaryRowId(summaryRow({ pairSource: 'k:a', pairDestination: 'k:b|k:c' })),
  );
  assert.equal(pairOfSummaryRow(summaryRow({ sourceName: '', sourceHost: '', destinationName: '', destinationHost: '', pairSource: 'k:', pairDestination: 'k:' })).label, 'Unknown → Unknown');
});

test('pair keys are always sent together', () => {
  const pair = { source: 'k:a', destination: 'k:', label: '' };
  const withPair = trafficParams({ ...NO_TRAFFIC_FILTERS, pair }, {});
  assert.equal(withPair.pair_source, 'k:a');
  assert.equal(withPair.pair_destination, 'k:');
  const without = trafficParams(NO_TRAFFIC_FILTERS, {});
  assert.equal('pair_source' in without, false);
  assert.equal('pair_destination' in without, false);
});

test('the filter state maps to request params with today\'s names', () => {
  const params = trafficParams(
    { search: 'ssh', type: 'Routed', protocol: '6', source: 'lap', destination: 'srv', user: 'u-1', pair: null },
    { from: '2026-12-03T00:00:00.000Z', to: undefined },
  );
  assert.deepEqual(params, {
    search: 'ssh', source: 'lap', destination: 'srv', type: 'Routed', protocol: '6', user: 'u-1',
    from: '2026-12-03T00:00:00.000Z', to: undefined,
  });
  assert.equal(trafficParams(NO_TRAFFIC_FILTERS, {}).type, undefined);
});

test('the pair expansion asks for newest first in the summary scope, with the pair and its own limit', () => {
  const base = { search: 'x', type: 'P2P', sort: 'source', dir: 'asc', page: 3, per_page: 25, from: 'f' };
  const params = pairExpansionParams(base, { source: 'k:a', destination: 'k:b', label: '' }, 15);
  assert.deepEqual(params, {
    search: 'x', type: 'P2P', from: 'f', pair_source: 'k:a', pair_destination: 'k:b', summary_scope: '1', page: 1, per_page: 15,
  });
  assert.equal(base.sort, 'source');
});

test('Load More counts flows and stops at the server limit', () => {
  assert.deepEqual(pairExpansionFooter(5, 12, 5), { text: 'Showing 5 of 12 connections', loadMore: true });
  assert.deepEqual(pairExpansionFooter(12, 12, 15), { text: 'Showing 12 of 12 connections', loadMore: false });
  assert.deepEqual(pairExpansionFooter(200, 900, PAIR_EXPANSION_LIMIT), { text: 'Showing 200 of 900 connections', loadMore: false });
  assert.equal(nextPairLimit(5), 15);
  assert.equal(nextPairLimit(195), PAIR_EXPANSION_LIMIT);
});

test('each view maps only its own sortable columns to the server sort', () => {
  assert.deepEqual(sortParams([{ id: 'time', desc: true }], DETAILED_SORT_KEYS), { sort: 'time', dir: 'desc' });
  assert.deepEqual(sortParams([{ id: 'source', desc: false }], DETAILED_SORT_KEYS), { sort: 'source', dir: 'asc' });
  assert.deepEqual(sortParams([{ id: 'traffic', desc: true }], DETAILED_SORT_KEYS), {});
  assert.deepEqual(sortParams([{ id: 'connections', desc: true }], SUMMARY_SORT_KEYS), { sort: 'connections', dir: 'desc' });
  assert.deepEqual(sortParams([{ id: 'time', desc: true }], SUMMARY_SORT_KEYS), {});
  assert.deepEqual(sortParams([], SUMMARY_SORT_KEYS), {});
});

test('the toolbar filters round-trip through table column filters, pair included', () => {
  const pair = { source: 'k:a', destination: 'k:b', label: 'a → b' };
  const state = { ...NO_TRAFFIC_FILTERS, search: 's', type: 'P2P' as const, protocol: '17', user: 'u-1', pair };
  const columns = trafficColumnFilters(state);
  assert.deepEqual(columns.map((c) => c.id), ['user', 'protocol', 'pair']);
  assert.deepEqual(applyTrafficColumnFilters(state, columns), state);
  const cleared = applyTrafficColumnFilters(state, columns.filter((c) => c.id !== 'pair'));
  assert.equal(cleared.pair, null);
  assert.equal(cleared.search, 's');
  assert.equal(hasTrafficFilters(NO_TRAFFIC_FILTERS), false);
  assert.equal(hasTrafficFilters({ ...NO_TRAFFIC_FILTERS, pair }), true);
});

test('the remembered view defaults to Summary', () => {
  assert.equal(readTrafficView('detailed'), 'detailed');
  assert.equal(readTrafficView('summary'), 'summary');
  assert.equal(readTrafficView(null), 'summary');
  assert.equal(readTrafficView('other'), 'summary');
});

test('a summary row becomes machines for the shared cells, with links only where today has them', () => {
  const peer = summaryTrafficRow(summaryRow({ sourceGeo: 'IL, Tel Aviv', destinationGeo: 'Tel Aviv', userId: 'u-1' }), users);
  assert.equal(peer.id, '["k:peer-a","k:peer-b"]');
  assert.equal(peer.source.name, 'laptop');
  assert.deepEqual(peer.source.geo_location, { country_code: 'IL', city_name: 'Tel Aviv' });
  assert.deepEqual(peer.destination.geo_location, { country_code: '', city_name: 'Tel Aviv' });
  assert.equal(machinePeerLink(peer.source), '/peers/peer-a');
  assert.equal(machinePeerLink(peer.destination), '/peers/peer-b');
  assert.equal(peer.user.name, 'Dana Levi');
  const resource = summaryTrafficRow(summaryRow({ destinationType: 'HOST_RESOURCE', destinationId: 'res-1', destinationName: 'db' }));
  assert.equal(machinePeerLink(resource.destination), undefined);
  assert.equal(resource.destination.name, 'db');
});

test('summary ports show the known protocols and the first four ports', () => {
  assert.deepEqual(summaryPorts(summaryRow({ protocols: [6, 17, 58], ports: ['22', '80', '443', '3389', '5432', '8080'] })), {
    protocols: ['TCP', 'UDP'], ports: ['22', '80', '443', '3389'], more: 2,
  });
});

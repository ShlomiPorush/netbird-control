import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ANONYMOUS_USER, changeLogFilters, enabledChangeConfirm, networkRoutersState, toggleResultNotice, proxyLogParams, proxyPageState, clampPageIndex, leftoverResourcesNotice, closeLogPair, deleteServiceConfirm, logFiltersFromColumns, NO_LOG_FILTERS, openLogPair, pairColumnFilters, viewLogFilters, lastPageIndex, legacyProxyPath, nextPairLimit, pairLogFilters, PAIR_EXPANSION_LIMIT, serviceMatches, serviceStatus, toggleServiceConfirm } from '../src/lib/proxyPages.ts';

const base = { status: 'failed', method: 'GET', userId: '', location: '10.0.0', from: '2026-12-01T00:00:00.000Z' };

test('old Reverse Proxy tab addresses open their new page', () => {
  assert.equal(legacyProxyPath(null), '/reverse-proxy/services');
  assert.equal(legacyProxyPath('services'), '/reverse-proxy/services');
  assert.equal(legacyProxyPath('infra'), '/reverse-proxy/clusters');
  assert.equal(legacyProxyPath('logs'), '/reverse-proxy/logs');
  assert.equal(legacyProxyPath('nothing'), '/reverse-proxy/services');
  assert.equal(legacyProxyPath('toString'), '/reverse-proxy/services');
});

test('a pair with a service and a user filters on both ids and keeps the base filters', () => {
  assert.deepEqual(pairLogFilters(base, { serviceId: 'svc-1', userId: 'u-1' }), {
    ...base, serviceId: 'svc-1', serviceEmpty: false, userId: 'u-1', userEmpty: false,
  });
});

test('a pair without a service id asks for requests without a service, not for every service', () => {
  const f = pairLogFilters(base, { serviceId: '', userId: 'u-1' });
  assert.equal(f.serviceId, undefined);
  assert.equal(f.serviceEmpty, true);
});

test('an anonymous pair asks for requests without a user', () => {
  const f = pairLogFilters({ ...base, userId: 'u-9' }, { serviceId: 'svc-1', userId: '' });
  assert.equal(f.userId, '');
  assert.equal(f.userEmpty, true);
});

test('the page index stays inside the pages that exist', () => {
  assert.equal(lastPageIndex(0, 25), 0);
  assert.equal(lastPageIndex(25, 25), 0);
  assert.equal(lastPageIndex(26, 25), 1);
  assert.equal(clampPageIndex(4, 60, 25), 2);
  assert.equal(clampPageIndex(1, 60, 25), 1);
  assert.equal(clampPageIndex(3, 0, 25), 0);
  assert.equal(clampPageIndex(-1, 60, 25), 0);
});

test('Load More grows the pair list by ten up to the expansion limit', () => {
  assert.equal(nextPairLimit(5), 15);
  assert.equal(nextPairLimit(195), PAIR_EXPANSION_LIMIT);
  assert.equal(nextPairLimit(PAIR_EXPANSION_LIMIT), PAIR_EXPANSION_LIMIT);
});

const svc = { id: 'svc-1', name: 'wiki', domain: 'wiki.example.com', enabled: true, status: 'active', cluster: 'eu.proxy', targetList: ['10.0.0.5:8080'] };

test('service status labels follow enabled first, then the NetBird status', () => {
  assert.deepEqual(serviceStatus({ enabled: false, status: 'error' }), { label: 'Disabled', tone: 'gray' });
  assert.equal(serviceStatus({ enabled: true, status: 'certificate_pending' }).label, 'Issuing Certificate…');
  assert.equal(serviceStatus({ enabled: true, status: 'pending' }).tone, 'orange');
  assert.equal(serviceStatus({ enabled: true, status: 'tunnel_not_created' }).label, 'Tunnel Not Created');
  assert.equal(serviceStatus({ enabled: true, status: 'certificate_failed' }).label, 'Error');
  assert.deepEqual(serviceStatus({ enabled: true, status: '' }), { label: 'Active', tone: 'green' });
});

test('service search covers name, domain, cluster, id and targets', () => {
  for (const q of ['WIKI', 'example.com', 'eu.proxy', 'svc-1', '10.0.0.5', '  ']) assert.equal(serviceMatches(svc, q), true, q);
  assert.equal(serviceMatches(svc, 'nothing'), false);
});

test('the disable and delete confirms keep resources another service uses, enable has no exception', () => {
  const disable = toggleServiceConfirm(svc);
  assert.equal(disable.title, 'Disable Service?');
  assert.match(disable.message, /disabled too, unless another enabled service still uses them/);
  const enable = toggleServiceConfirm({ ...svc, enabled: false });
  assert.equal(enable.title, 'Enable Service?');
  assert.equal(enable.danger, false);
  assert.doesNotMatch(enable.message, /unless/);
  const del = deleteServiceConfirm({ domain: '', name: 'wiki' });
  assert.match(del.message, /^"wiki" stops serving/);
  assert.match(del.message, /deleted too, unless another service still uses them/);
  for (const t of [disable, enable, del]) assert.doesNotMatch(t.title + t.message, /[–—]/);
});

test('log column filters become the server filters', () => {
  assert.deepEqual(logFiltersFromColumns([], ''), { status: 'all', method: 'all', userId: '', userEmpty: undefined, location: '', serviceId: undefined, serviceEmpty: undefined, from: undefined, to: undefined });
  const f = logFiltersFromColumns([
    { id: 'status_filter', value: 'failed' },
    { id: 'method', value: 'POST' },
    { id: 'user', value: 'u-1' },
    { id: 'service', value: { id: 'svc-1', name: 'wiki' } },
  ], '10.0', { from: '2026-12-01T00:00:00.000Z' });
  assert.equal(f.status, 'failed');
  assert.equal(f.method, 'POST');
  assert.equal(f.userId, 'u-1');
  assert.equal(f.serviceId, 'svc-1');
  assert.equal(f.serviceEmpty, undefined);
  assert.equal(f.location, '10.0');
  assert.equal(f.from, '2026-12-01T00:00:00.000Z');
});

test('a summary pair opens Detailed with its exact service and user, empty ones included', () => {
  const base = [{ id: 'status_filter', value: 'failed' }, { id: 'service', value: { id: 'svc-old', name: 'old' } }, { id: 'user', value: 'u-old' }];
  const named = pairColumnFilters(base, { serviceId: 'svc-1', serviceName: 'wiki', userId: 'u-1' });
  assert.deepEqual(named, [
    { id: 'status_filter', value: 'failed' },
    { id: 'service', value: { id: 'svc-1', name: 'wiki' } },
    { id: 'user', value: 'u-1' },
  ]);
  const empty = logFiltersFromColumns(pairColumnFilters(base, { serviceId: '', serviceName: 'Unknown Service', userId: '' }), '');
  assert.equal(empty.serviceId, undefined);
  assert.equal(empty.serviceEmpty, true);
  assert.equal(empty.userId, '');
  assert.equal(empty.userEmpty, true);
});

const summaryFilters = [{ id: 'status_filter', value: 'failed' }, { id: 'user', value: 'u-old' }];
const anonymousPair = { serviceId: 'svc-1', serviceName: 'wiki', userId: '' };
const setFilterValue = (filters: { id: string; value: unknown }[], id: string, value: unknown) =>
  value === undefined
    ? filters.filter((f) => f.id !== id)
    : filters.some((f) => f.id === id)
      ? filters.map((f) => (f.id === id ? { id, value } : f))
      : [...filters, { id, value }];

const sentUser = (filters: { id: string; value: unknown }[]) => {
  const f = logFiltersFromColumns(filters, '');
  return { userId: f.userId, userEmpty: f.userEmpty };
};

test('opening a pair in Detailed and coming back leaves the Summary filters as they were', () => {
  const start = changeLogFilters(NO_LOG_FILTERS, 'summary', summaryFilters);
  const opened = openLogPair(start, anonymousPair);
  assert.deepEqual(viewLogFilters(opened, 'summary'), summaryFilters);
  assert.deepEqual(viewLogFilters(opened, 'detailed'), [
    { id: 'status_filter', value: 'failed' },
    { id: 'service', value: { id: 'svc-1', name: 'wiki' } },
    { id: 'user', value: ANONYMOUS_USER },
  ]);
  const edited = changeLogFilters(opened, 'detailed', [...viewLogFilters(opened, 'detailed'), { id: 'method', value: 'POST' }]);
  assert.deepEqual(viewLogFilters(edited, 'summary'), summaryFilters);
  const back = closeLogPair(edited);
  assert.deepEqual(viewLogFilters(back, 'summary'), summaryFilters);
  assert.deepEqual(viewLogFilters(back, 'detailed'), summaryFilters);
});

test('Detailed without an open pair shares the Summary filters', () => {
  const s = changeLogFilters(NO_LOG_FILTERS, 'detailed', summaryFilters);
  assert.deepEqual(viewLogFilters(s, 'summary'), summaryFilters);
});

test('a request never asks for both a user and no user', () => {
  const opened = openLogPair(changeLogFilters(NO_LOG_FILTERS, 'summary', summaryFilters), anonymousPair);
  assert.deepEqual(sentUser(viewLogFilters(opened, 'detailed')), { userId: '', userEmpty: true });
  const picked = changeLogFilters(opened, 'detailed', setFilterValue(viewLogFilters(opened, 'detailed'), 'user', 'u-2'));
  assert.deepEqual(sentUser(viewLogFilters(picked, 'detailed')), { userId: 'u-2', userEmpty: undefined });
  for (const view of ['summary', 'detailed'] as const) {
    for (const state of [opened, picked, closeLogPair(picked)]) {
      const f = sentUser(viewLogFilters(state, view));
      assert.ok(!(f.userId && f.userEmpty), JSON.stringify(f));
    }
  }
});

test('a delete that left network resources behind names them and points to Networks', () => {
  assert.equal(leftoverResourcesNotice(undefined), null);
  assert.equal(leftoverResourcesNotice([]), null);
  const notice = leftoverResourcesNotice(['a.internal', 'b.internal']);
  assert.ok(notice);
  assert.equal(notice.title, 'Service Deleted');
  assert.equal(notice.message, "The service was deleted, but these network resources couldn't be deleted: a.internal, b.internal. Delete them in Networks.");
  assert.equal(notice.danger, false);
  assert.doesNotMatch(notice.title + notice.message, /[–—]/);
});

test('a failed status request shows NetBird as unreachable, also when older data is still cached', () => {
  const data = { available: true, clusters: [], services: [] };
  assert.equal(proxyPageState({ isPending: true, isError: false, data: undefined }), 'loading');
  assert.equal(proxyPageState({ isPending: false, isError: false, data }), 'ready');
  assert.equal(proxyPageState({ isPending: false, isError: true, data }), 'unreachable');
  assert.equal(proxyPageState({ isPending: false, isError: true, data: undefined }), 'unreachable');
  assert.equal(proxyPageState({ isPending: false, isError: false, data: { ...data, readError: true } }), 'unreachable');
  assert.equal(proxyPageState({ isPending: false, isError: false, data: { ...data, available: false } }), 'unavailable');
});

test('All Users after opening an anonymous pair asks for neither a user nor no user', () => {
  const opened = openLogPair(changeLogFilters(NO_LOG_FILTERS, 'summary', summaryFilters), anonymousPair);
  const before = proxyLogParams('', logFiltersFromColumns(viewLogFilters(opened, 'detailed'), ''));
  assert.deepEqual([before.user_empty, before.user_id], ['1', undefined]);
  const allUsers = changeLogFilters(opened, 'detailed', setFilterValue(viewLogFilters(opened, 'detailed'), 'user', undefined));
  const params = proxyLogParams('', logFiltersFromColumns(viewLogFilters(allUsers, 'detailed'), ''));
  assert.deepEqual(params, { status: 'failed', service_id: 'svc-1' });
});

test('picking a user after opening an anonymous pair asks for that user only', () => {
  const opened = openLogPair(changeLogFilters(NO_LOG_FILTERS, 'summary', summaryFilters), anonymousPair);
  const picked = changeLogFilters(opened, 'detailed', setFilterValue(viewLogFilters(opened, 'detailed'), 'user', 'u-2'));
  const params = proxyLogParams('', logFiltersFromColumns(viewLogFilters(picked, 'detailed'), ''));
  assert.deepEqual(params, { status: 'failed', user_id: 'u-2', service_id: 'svc-1' });
});

test('a save that changes Service Enabled asks the same question as the row menu, a save that does not asks nothing', () => {
  const stored = { domain: 'wiki.example.com', name: 'wiki', enabled: true };
  assert.equal(enabledChangeConfirm(stored, {}), null);
  assert.equal(enabledChangeConfirm(stored, { name: 'renamed' }), null);
  assert.deepEqual(enabledChangeConfirm(stored, { enabled: false }), toggleServiceConfirm(stored));
  const off = { ...stored, enabled: false };
  assert.deepEqual(enabledChangeConfirm(off, { enabled: true }), toggleServiceConfirm(off));
  assert.equal(enabledChangeConfirm(off, { enabled: true })?.confirmText, 'Enable');
});

test('an Enable or Disable that left network resources behind names them and points to Networks', () => {
  assert.equal(leftoverResourcesNotice([], 'disable'), null);
  assert.equal(leftoverResourcesNotice(undefined, 'enable'), null);
  assert.deepEqual(leftoverResourcesNotice(['a.internal', 'b.internal'], 'disable'), {
    title: 'Service Disabled',
    message: "The service was disabled, but these network resources couldn't be disabled: a.internal, b.internal. Check them in Networks.",
    confirmText: 'OK',
    danger: false,
  });
  assert.deepEqual(leftoverResourcesNotice(['a.internal'], 'enable'), {
    title: 'Service Enabled',
    message: "The service was enabled, but these network resources couldn't be enabled: a.internal. Check them in Networks.",
    confirmText: 'OK',
    danger: false,
  });
  assert.equal(leftoverResourcesNotice(['a.internal'], 'delete')?.title, 'Service Deleted');
});

test('a toggle result names its notice from the enabled value that was sent', () => {
  assert.equal(toggleResultNotice({ enabled: false }, { failedResources: ['a.internal'] })?.title, 'Service Disabled');
  assert.equal(toggleResultNotice({ enabled: true }, { failedResources: ['a.internal'] })?.title, 'Service Enabled');
  assert.equal(toggleResultNotice({ name: 'x' }, { failedResources: ['a.internal'] }), null);
  assert.equal(toggleResultNotice({ enabled: true }, { failedResources: [] }), null);
  assert.equal(toggleResultNotice({ enabled: true }, {}), null);
});

test('the Expose wizard trusts only a routers read made after it opened or the network was chosen', () => {
  const listed = { routersListed: true };
  const read = (over: Partial<{ isFetchedAfterMount: boolean; fetchStatus: 'fetching' | 'paused' | 'idle'; isSuccess: boolean; data: { routersListed?: boolean } }>) =>
    ({ isFetchedAfterMount: true, fetchStatus: 'idle' as const, isSuccess: true, data: listed, ...over });
  assert.equal(networkRoutersState(false, read({})), 'none');
  assert.equal(networkRoutersState(true, read({ isFetchedAfterMount: false })), 'loading');
  assert.equal(networkRoutersState(true, read({ fetchStatus: 'fetching' })), 'loading');
  assert.equal(networkRoutersState(true, read({ fetchStatus: 'paused' })), 'loading');
  assert.equal(networkRoutersState(true, read({})), 'listed');
  assert.equal(networkRoutersState(true, read({ isSuccess: false })), 'failed');
  assert.equal(networkRoutersState(true, read({ data: { routersListed: false } })), 'failed');
});

const test = require('node:test');
const assert = require('node:assert/strict');

{ const core = require('../lib/core'); core.pool.query = async () => ({ rows: [] }); }
const nb = require('../lib/netbird');
const clone = (v) => JSON.parse(JSON.stringify(v));
let services;
const GROUPS = [
    { id: 'g-sso', name: 'SSO Only', peers: [], resources: [] },
    { id: 'g-net', name: 'NetBird Only', peers: [], resources: [] },
    { id: 'g-empty', name: 'Really Empty', peers: [], resources: [] },
];
const RESOURCES = [
    { id: 'r-proxy', name: 'proxy.internal', address: 'proxy.internal', groups: [] },
    { id: 'r-alone', name: 'alone.internal', address: 'alone.internal', groups: [] },
];
const POLICIES = [{ id: 'pol', name: 'Policy', enabled: true, rules: [{ enabled: true, sources: ['g-other'], destinations: ['g-other'] }] }];
nb.netbirdGet = async (path) => (path === '/api/groups' ? clone(GROUPS) : null);
nb.netbirdReq = async (method, path) => (path === '/api/reverse-proxies/services' ? clone(services) : { status: 404, body: {} });
nb.getUsageData = async () => ({ resources: clone(RESOURCES), policies: clone(POLICIES), networks: [{ id: 'n1', name: 'Net', resources: ['r-proxy', 'r-alone'] }], routes: [], nameservers: [], zones: [], setupKeys: [] });
const { scanCleanup } = require('../db');

const service = {
    id: 's1', private: true, access_groups: ['g-net'],
    auth: { bearer_auth: { enabled: true, distribution_groups: ['g-sso'] } },
    targets: [{ target_type: 'domain', target_id: 'r-proxy', port: 80 }],
};
const ids = (list) => list.map((x) => x.id).sort();

test('groups and resources a Reverse Proxy service uses are not offered for cleanup', async () => {
    services = { status: 200, body: [service] };
    const report = await scanCleanup();
    assert.deepEqual(ids(report.emptyGroups), ['g-empty']);
    assert.deepEqual(ids(report.unreachableResources), ['r-alone']);
    assert.equal(report.proxyUnread, undefined);
});

test('no Reverse Proxy in NetBird lists everything as before', async () => {
    services = { status: 404, body: { message: 'not found' } };
    const report = await scanCleanup();
    assert.deepEqual(ids(report.emptyGroups), ['g-empty', 'g-net', 'g-sso']);
    assert.deepEqual(ids(report.unreachableResources), ['r-alone', 'r-proxy']);
    assert.equal(report.proxyUnread, undefined);
});

test('an unread services list leaves both lists out and says so', async () => {
    for (const failed of [{ status: 503, body: {} }, { status: 0, error: 'timeout' }, { status: 200, body: { oops: true } }]) {
        services = failed;
        const report = await scanCleanup();
        assert.equal(report.proxyUnread, true);
        assert.deepEqual(report.emptyGroups, []);
        assert.deepEqual(report.unreachableResources, []);
        assert.ok(Array.isArray(report.stalePeers));
    }
});

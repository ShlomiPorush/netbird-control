const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { ssoServer } = require('./helpers/sso-server');
const { seamSkipReason, createDatabase } = require('./helpers/pg-test');

const skip = seamSkipReason();
const h = ssoServer();
let database, client;

const DAY = '2026-11-20';
const rows = [];
const add = (n, { service = '', user = '', status = 200, method = 'GET', hour = 10 }) => {
    for (let k = 0; k < n; k++) {
        rows.push([`log-${rows.length}`, `${DAY}T${String(hour).padStart(2, '0')}:${String(k % 60).padStart(2, '0')}:00Z`, service, service ? `${service} name` : '', method, status, user, user ? `${user} name` : '']);
    }
};
add(4, { service: 'svc-a', user: 'alice' });
add(2, { service: 'svc-a', user: 'alice', status: 502 });
add(3, { service: 'svc-a' });
add(5, { user: 'alice' });
add(2, { user: 'alice', method: 'POST' });
add(6, {});
add(3, { service: 'svc-b', user: 'bob', hour: 23 });
add(1, { service: 'svc-b', user: 'bob', hour: 9 });

before(async () => {
    if (skip) return;
    database = await createDatabase();
    client = await database.client();
    await client.query(`CREATE TABLE proxy_access_logs (
        id TEXT, tenant TEXT NOT NULL DEFAULT '', timestamp TIMESTAMPTZ NOT NULL, service_id TEXT DEFAULT '', service_name TEXT DEFAULT '',
        protocol TEXT DEFAULT '', method TEXT DEFAULT '', host TEXT DEFAULT '', path TEXT DEFAULT '', duration_ms BIGINT DEFAULT 0,
        status_code INT DEFAULT 0, source_ip TEXT DEFAULT '', reason TEXT DEFAULT '', user_id TEXT DEFAULT '', user_name TEXT DEFAULT '',
        auth_method TEXT DEFAULT '', country_code TEXT DEFAULT '', city_name TEXT DEFAULT '', bytes_upload BIGINT DEFAULT 0,
        bytes_download BIGINT DEFAULT 0, metadata JSONB, received_at TIMESTAMPTZ DEFAULT NOW(), PRIMARY KEY (tenant, id))`);
    for (const r of rows) {
        await client.query('INSERT INTO proxy_access_logs (id, timestamp, service_id, service_name, method, status_code, user_id, user_name) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)', r);
    }
    await h.start({
        beforeRequire(d) {
            const core = require('../lib/core');
            core.pool.query = (text, params) => (/proxy_access_logs/.test(String(text)) ? client.query(text, params) : Promise.resolve({ rows: [], rowCount: 0 }));
            Object.assign(d, {
                ensureUsersFresh: async () => { },
                ensurePeersFresh: async () => { },
                resolveViewer: async (oid) => ({ user_id: oid, role: 'admin', name: oid, email: `${oid}@example.com`, auto_groups: [] }),
                fetchUserGroups: async () => [],
                getUserPeerGroupIds: async () => [],
                getApproverGroupIds: () => [],
                isActiveDelegate: async () => false,
                resolveFeaturePerms: () => ({ 'proxy.manage': true }),
                getAllGrants: async () => ({}),
                recordAudit: async () => { },
            });
        },
    });
});
after(async () => {
    if (skip) return;
    await h.stop();
    await client.end();
    await database.drop();
});

const query = (params) => new URLSearchParams(params).toString();
const pairFilters = (row) => ({
    ...(row.serviceId ? { service_id: row.serviceId } : { service_empty: '1' }),
    ...(row.userId ? { user_id: row.userId } : { user_empty: '1' }),
});

test('the summary count, the pair expansion and the detailed total agree for every pair under the same base filters', { skip }, async () => {
    const bases = [
        {},
        { status: 'success', method: 'GET' },
        { from: `${DAY}T00:00:00Z`, to: `${DAY}T22:00:00Z` },
        { status: 'failed' },
    ];
    for (const base of bases) {
        const summary = await h.call('admin', 'GET', `/api/reverse-proxy-logs/summary?${query(base)}`);
        assert.equal(summary.status, 200, summary.text);
        assert.ok(summary.json.rows.length > 0, JSON.stringify(base));
        let sum = 0;
        for (const row of summary.json.rows) {
            const pair = { ...base, ...pairFilters(row) };
            const expansion = await h.call('admin', 'GET', `/api/reverse-proxy-logs?${query({ ...pair, page: '1', per_page: '200' })}`);
            const detailed = await h.call('admin', 'GET', `/api/reverse-proxy-logs?${query({ ...pair, page: '1', per_page: '5' })}`);
            const label = `${JSON.stringify(base)} ${row.serviceId || '-'}/${row.userId || '-'}`;
            assert.equal(expansion.json.totalCapped, false);
            assert.equal(expansion.json.logs.length, row.requests, label);
            assert.equal(detailed.json.total, row.requests, label);
            assert.ok(expansion.json.logs.every((l) => l.service_id === row.serviceId && l.user_id === row.userId), label);
            const narrowed = await h.call('admin', 'GET', `/api/reverse-proxy-logs/summary?${query(pair)}`);
            assert.deepEqual(narrowed.json.rows.map((r) => [r.serviceId, r.userId, r.requests]), [[row.serviceId, row.userId, row.requests]], label);
            sum += row.requests;
        }
        const all = await h.call('admin', 'GET', `/api/reverse-proxy-logs?${query({ ...base, page: '1', per_page: '1' })}`);
        assert.equal(all.json.total, sum, JSON.stringify(base));
    }
});

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const crypto = require('crypto');
const { ssoServer } = require('./helpers/sso-server');

const MAIN = 'account-main';
const TENANT = 'account-tenant';
const token = () => crypto.randomBytes(24).toString('hex');
const T = { main: token(), tenant: token() };
const owner = new Map([[T.main, MAIN], [T.tenant, TENANT]]);

let calls = [];
let answers = {};
const nbServer = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
        const url = new URL(req.url, 'http://netbird');
        const account = owner.get(String(req.headers.authorization || '').replace(/^Token /, ''));
        const send = (status, out) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(out)); };
        if (!account) return send(401, { message: 'token invalid' });
        const body = raw ? JSON.parse(raw) : undefined;
        calls.push({ account, method: req.method, path: url.pathname, body });
        const answer = answers[`${req.method} ${url.pathname}`];
        if (answer === 'drop') return req.socket.destroy();
        if (answer) return send(answer.status, answer.body);
        if (url.pathname === '/api/accounts') return send(200, [{ id: account, settings: {} }]);
        if (url.pathname === '/api/integrations/msp/switcher') return send(200, [TENANT, MAIN].map((id) => ({ id, account_id: id, name: id })));
        if (req.method === 'GET' && url.pathname === '/api/dns/settings') return send(200, { disabled_management_groups: ['g1'] });
        if (req.method === 'GET' && /^\/api\/dns\/nameservers\/./.test(url.pathname)) return send(200, { id: 'ns1', name: 'Office DNS' });
        if (req.method === 'GET' && /^\/api\/dns\/zones\/[^/]+\/records\/./.test(url.pathname)) return send(200, { id: 'r1', name: 'www.example.com', type: 'A' });
        if (req.method === 'GET' && /^\/api\/dns\/zones\/./.test(url.pathname)) return send(200, { id: 'z1', name: 'Example', domain: 'example.com' });
        if (req.method === 'GET') return send(200, []);
        if (req.method === 'DELETE') return send(200, {});
        return send(200, { id: 'new-id', ...body });
    });
});

const audits = [];
const h = ssoServer();
let nb;
before(async () => {
    await new Promise((r) => nbServer.listen(0, '127.0.0.1', r));
    await h.start({
        env: { NETBIRD_API_URL: `http://127.0.0.1:${nbServer.address().port}`, NETBIRD_API_TOKEN: T.main, NETBIRD_READONLY: '' },
        beforeRequire: (db) => {
            nb = require('../lib/netbird');
            const perms = { manager: ['networks.manage'], support: ['tenants.support'], both: ['networks.manage', 'tenants.support'], temp: ['temp.manage'] };
            db.resolveViewer = async (sub) => ({ user_id: sub, email: `${sub}@example.com`, name: sub, role: sub === 'admin' ? 'admin' : 'user', auto_groups: [] });
            const realPerms = db.resolveFeaturePerms;
            db.resolveFeaturePerms = (a) => ({ ...realPerms(a), ...Object.fromEntries((perms[a.userId] || []).map((p) => [p, true])) });
            db.isActiveDelegate = async () => false;
            db.recordAudit = async (entry) => { audits.push(entry); };
            const core = require('../lib/core');
            core.pool.query = async () => ({ rows: [], rowCount: 0 });
            core.pool.connect = async () => ({ query: core.pool.query, release() { } });
        },
    });
    nb.setTenantTokenInMemory([TENANT], T.tenant);
});
after(async () => {
    await h.stop();
    nbServer.closeAllConnections();
    await new Promise((r) => nbServer.close(r));
});
beforeEach(() => {
    calls = [];
    answers = {};
    audits.length = 0;
});

const inTenant = { 'x-tenant-account': TENANT };
const writes = () => calls.filter((c) => c.method !== 'GET').map(({ account, method, path, body }) => ({ account, method, path, body }));
const auditOf = () => audits.map((a) => [a.action, a.target, (a.meta && a.meta.tenant) || undefined]);

test('admins and network managers manage DNS on the main account, everyone else is refused', async () => {
    for (const who of ['admin', 'manager', 'both']) {
        const r = await h.call(who, 'GET', '/api/dns/nameservers');
        assert.equal(r.status, 200, `${who}: ${r.text}`);
    }
    for (const who of ['support', 'temp', 'plain']) {
        for (const [method, path] of [['GET', '/api/dns/nameservers'], ['POST', '/api/dns/zones'], ['PUT', '/api/dns/settings']]) {
            const r = await h.call(who, method, path, method === 'GET' ? undefined : { name: 'x' });
            assert.equal(r.status, 403, `${who} ${method} ${path}: ${r.text}`);
        }
    }
    assert.deepEqual(writes(), []);
});

test('in a tenant, admins and Tenant Support manage its DNS, and nothing reaches the main account', async () => {
    for (const who of ['admin', 'support', 'both']) {
        calls = [];
        const r = await h.call(who, 'POST', '/api/dns/nameservers', { name: who }, inTenant);
        assert.equal(r.status, 200, `${who}: ${r.text}`);
        assert.deepEqual(writes().map((w) => w.account), [TENANT], who);
    }
    calls = [];
    const manager = await h.call('manager', 'POST', '/api/dns/nameservers', { name: 'x' }, inTenant);
    assert.equal(manager.status, 403, manager.text);
    assert.deepEqual(writes(), []);
    assert.deepEqual(auditOf().map((a) => a[2]), [TENANT, TENANT, TENANT]);
});

test('a nameserver is sent to NetBird as given and recorded under its name', async () => {
    const body = {
        name: 'Office DNS', description: '', primary: false, domains: ['corp.example'], search_domains_enabled: true, enabled: true, groups: ['g1'],
        nameservers: [1, 2, 3, 4].map((n) => ({ ip: `10.0.0.${n}`, ns_type: 'udp', port: 53 })),
    };
    const created = await h.call('manager', 'POST', '/api/dns/nameservers', body);
    assert.equal(created.status, 200, created.text);
    assert.equal(created.json.id, 'new-id');
    const updated = await h.call('manager', 'PUT', '/api/dns/nameservers/ns1', { ...body, enabled: false });
    assert.equal(updated.status, 200, updated.text);
    const removed = await h.call('manager', 'DELETE', '/api/dns/nameservers/ns1');
    assert.equal(removed.status, 200, removed.text);
    assert.deepEqual(writes(), [
        { account: MAIN, method: 'POST', path: '/api/dns/nameservers', body },
        { account: MAIN, method: 'PUT', path: '/api/dns/nameservers/ns1', body: { ...body, enabled: false } },
        { account: MAIN, method: 'DELETE', path: '/api/dns/nameservers/ns1', body: undefined },
    ]);
    assert.deepEqual(auditOf(), [
        ['dns.nameserver.create', 'Office DNS', undefined],
        ['dns.nameserver.update', 'Office DNS', undefined],
        ['dns.nameserver.delete', 'Office DNS', undefined],
    ]);
});

test('zones and their records go to their own NetBird paths', async () => {
    const zone = { name: 'Example', domain: 'example.com', enabled: true, enable_search_domain: false, distribution_groups: ['g1'] };
    const record = { name: 'www.example.com', type: 'A', content: '10.0.0.5', ttl: 300 };
    for (const [method, path, body] of [
        ['POST', '/api/dns/zones', zone],
        ['PUT', '/api/dns/zones/z1', zone],
        ['POST', '/api/dns/zones/z1/records', record],
        ['PUT', '/api/dns/zones/z1/records/r1', record],
        ['DELETE', '/api/dns/zones/z1/records/r1'],
        ['DELETE', '/api/dns/zones/z1'],
    ]) {
        const r = await h.call('admin', method, path, body);
        assert.equal(r.status, 200, `${method} ${path}: ${r.text}`);
    }
    assert.deepEqual(writes().map((w) => `${w.method} ${w.path}`), [
        'POST /api/dns/zones', 'PUT /api/dns/zones/z1', 'POST /api/dns/zones/z1/records',
        'PUT /api/dns/zones/z1/records/r1', 'DELETE /api/dns/zones/z1/records/r1', 'DELETE /api/dns/zones/z1',
    ]);
    assert.deepEqual(writes()[2].body, record);
    assert.deepEqual(auditOf().map((a) => [a[0], a[1]]), [
        ['dns.zone.create', 'example.com'], ['dns.zone.update', 'example.com'],
        ['dns.record.create', 'www.example.com A'], ['dns.record.update', 'www.example.com A'],
        ['dns.record.delete', 'www.example.com A'], ['dns.zone.delete', 'example.com'],
    ]);
});

test('the DNS settings save without a name, also with no groups left', async () => {
    const read = await h.call('manager', 'GET', '/api/dns/settings');
    assert.deepEqual(read.json, { disabled_management_groups: ['g1'] });
    const r = await h.call('manager', 'PUT', '/api/dns/settings', { disabled_management_groups: [] });
    assert.equal(r.status, 200, r.text);
    assert.deepEqual(writes(), [{ account: MAIN, method: 'PUT', path: '/api/dns/settings', body: { disabled_management_groups: [] } }]);
    assert.deepEqual(auditOf(), [['dns.settings.update', 'DNS management disabled for 0 groups', undefined]]);
});

test('a body that is not an object is refused before NetBird is called', async () => {
    const r = await h.call('admin', 'POST', '/api/dns/nameservers', ['x']);
    assert.equal(r.status, 400, r.text);
    assert.deepEqual(writes(), []);
});

test("NetBird's refusal is passed on and nothing is recorded", async () => {
    answers['POST /api/dns/nameservers'] = { status: 422, body: { message: 'invalid nameserver IP', code: 422 } };
    const r = await h.call('admin', 'POST', '/api/dns/nameservers', { name: 'Bad' });
    assert.equal(r.status, 502, r.text);
    assert.equal(r.json.error, 'invalid nameserver IP');
    assert.equal(r.json.code, undefined);
    assert.deepEqual(audits, []);
});

test('a write NetBird did not confirm is reported as unclear, not as done', async () => {
    for (const answer of [{ status: 500, body: { message: 'internal' } }, 'drop']) {
        answers['PUT /api/dns/zones/z1'] = answer;
        const r = await h.call('admin', 'PUT', '/api/dns/zones/z1', { domain: 'example.com' });
        assert.equal(r.status, 502, r.text);
        assert.equal(r.json.code, 'unclear');
        assert.match(r.json.error, /Refresh to check/);
    }
    assert.deepEqual(audits, []);
});

test('a list NetBird could not give is an error, not an empty list', async () => {
    answers['GET /api/dns/zones'] = { status: 500, body: { message: 'internal' } };
    const r = await h.call('admin', 'GET', '/api/dns/zones');
    assert.equal(r.status, 502, r.text);
    assert.match(r.json.error, /Couldn't read the DNS zones/);
});

test('a nameserver or zone change makes the group usage read again, a record change does not', async () => {
    const usageReads = () => calls.filter((c) => c.method === 'GET' && c.path === '/api/dns/nameservers').length;
    await nb.getUsageData();
    await nb.getUsageData();
    assert.equal(usageReads(), 1);
    for (const [method, path, again] of [
        ['POST', '/api/dns/nameservers', true],
        ['PUT', '/api/dns/zones/z1', true],
        ['POST', '/api/dns/zones/z1/records', false],
        ['PUT', '/api/dns/settings', false],
    ]) {
        const before = usageReads();
        assert.equal((await h.call('admin', method, path, { name: 'x', type: 'A' })).status, 200);
        await nb.getUsageData();
        assert.equal(usageReads() - before, again ? 1 : 0, `${method} ${path}`);
    }
});

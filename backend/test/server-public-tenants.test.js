const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const crypto = require('crypto');
const { ssoServer } = require('./helpers/sso-server');
const { buildOpenApiSpec } = require('../openapi');

const MAIN = 'account-main';
const newToken = () => crypto.randomBytes(24).toString('hex');
const mainToken = newToken();
const USAGE = { active_users: 3, total_users: 5, active_peers: 7, total_peers: 9 };
const USAGE_OUT = { activeUsers: 3, totalUsers: 5, activePeers: 7, totalPeers: 9 };
const json = (status, body) => ({ status, body });

let list;
let msp;
let accountOf;
let billing;
let accountAnswers;
let splitListAt;
let seen;
const nbServer = http.createServer((req, res) => {
    const path = req.url.split('?')[0];
    const token = String(req.headers.authorization || '').replace(/^Token /, '');
    const account = accountOf.get(token);
    const send = ({ status, body }) => {
        res.writeHead(status, { 'content-type': 'application/json' });
        const bytes = Buffer.from(JSON.stringify(body));
        if (path !== '/api/integrations/msp/tenants' || !splitListAt) return res.end(bytes);
        const cut = bytes.indexOf(Buffer.from(splitListAt)) + 1;
        res.write(bytes.subarray(0, cut));
        return setTimeout(() => res.end(bytes.subarray(cut)), 50);
    };
    seen.push({ path, account, method: req.method });
    if (!account) return send(json(401, { message: 'token invalid' }));
    if (path === '/api/accounts') return send((account !== MAIN && accountAnswers.shift()) || json(200, [{ id: account }]));
    if (path === '/api/integrations/msp') return send(msp);
    if (path === '/api/integrations/msp/tenants') return send(list);
    const own = billing.get(account) || {};
    if (path === '/api/integrations/billing/usage') return send(own.usage || json(200, USAGE));
    if (path === '/api/integrations/billing/subscription') return send(own.subscription || json(200, { plan_tier: 'business' }));
    return send(json(200, []));
});

const h = ssoServer();
let nb;
let apiKeys;
const keyRows = new Map();
const audits = [];
let failAudit = false;
before(async () => {
    await new Promise((r) => nbServer.listen(0, '127.0.0.1', r));
    await h.start({
        env: { NETBIRD_API_URL: `http://127.0.0.1:${nbServer.address().port}`, NETBIRD_API_TOKEN: mainToken, NETBIRD_READONLY: '' },
        beforeRequire: () => {
            nb = require('../lib/netbird');
            apiKeys = require('../lib/api-keys');
            const core = require('../lib/core');
            core.pool.query = async (sql, params) => {
                const text = typeof sql === 'string' ? sql : sql.text;
                const values = typeof sql === 'string' ? params : sql.values;
                if (/FROM api_keys WHERE key_prefix/.test(text)) return { rows: [keyRows.get(values[0])].filter(Boolean) };
                if (/INSERT INTO app_audit/.test(text)) {
                    if (failAudit) throw new Error('audit write failed');
                    audits.push({ actor: values[0], action: values[3], meta: JSON.parse(values[5]), timeout: sql.query_timeout });
                }
                return { rows: [], rowCount: 0 };
            };
            core.pool.connect = async () => ({ query: core.pool.query, release() { } });
        },
    });
});
after(async () => {
    await h.stop();
    nbServer.closeAllConnections();
    await new Promise((r) => nbServer.close(r));
});

let lastTenant = 0;
function tenant(fields = {}, { token = newToken(), answersAs } = {}) {
    const id = `tenant-${++lastTenant}`;
    if (token) {
        accountOf.set(token, answersAs || id);
        nb.setTenantTokenInMemory([id], token);
    }
    const row = { id, name: `Name ${id}`, domain: `${id}.example.com`, status: 'active', created_at: '2026-01-02T03:04:05Z', ...fields };
    list.body.push(row);
    return id;
}
beforeEach(() => {
    list = json(200, []);
    msp = json(200, { activated_at: '2026-01-01T00:00:00Z' });
    accountOf = new Map([[mainToken, MAIN]]);
    billing = new Map();
    accountAnswers = [];
    splitListAt = '';
    seen = [];
    audits.length = 0;
    failAudit = false;
});

function newKey(scopes = ['tenants:read']) {
    const key = 'nbc_' + crypto.randomBytes(32).toString('base64url');
    const prefix = key.slice(0, 12);
    keyRows.set(prefix, {
        id: keyRows.size + 1, name: 'Reader', key_prefix: prefix, key_hash: crypto.createHash('sha256').update(key).digest('hex'),
        scopes, allowed_ips: [], revoked_at: null, expires_at: null, last_used_at: new Date(),
    });
    return key;
}
async function read(key = newKey()) {
    const res = await fetch(h.url('/api/v1/tenants'), { headers: key ? { authorization: `Bearer ${key}` } : {}, redirect: 'manual' });
    const text = await res.text();
    return { status: res.status, text, json: JSON.parse(text) };
}
async function readOne() {
    const r = await read();
    assert.equal(r.status, 200, r.text);
    return r.json.tenants[0];
}
const billingReads = () => seen.filter((s) => s.path.startsWith('/api/integrations/billing/'));

test('a tenant has exactly the documented fields, and nothing NetBird sends beside them', async () => {
    const token = newToken();
    const id = tenant({ groups: [{ id: 'group-secret', role: 'admin' }], dns_challenge: 'challenge-secret', activated_at: '2026-01-03T00:00:00Z' }, { token });
    const r = await read();
    assert.equal(r.status, 200, r.text);
    assert.deepEqual(r.json, {
        tenants: [{
            id, name: `Name ${id}`, domain: `${id}.example.com`, status: 'active', createdAt: '2026-01-02T03:04:05.000Z',
            plan: { tier: 'business' }, usage: USAGE_OUT,
        }],
    });
    for (const hidden of [token, mainToken, 'group-secret', 'challenge-secret']) assert.ok(!r.text.includes(hidden));
    assert.ok(seen.every((s) => s.method === 'GET'));
});

test('an MSP account without tenants gets an empty list', async () => {
    const r = await read();
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { tenants: [] });
});

test('a tenant list that is unreadable or malformed fails the whole request', async () => {
    const good = { id: 'tenant-good', name: 'Good', status: 'invited' };
    const cases = {
        'HTTP 401': json(401, { message: 'token invalid' }),
        'HTTP 500 with a list': json(500, [good]),
        'HTTP 206 with a list': json(206, [good]),
        'an object': json(200, { tenants: [good] }),
        'null': json(200, null),
        'a row without an id': json(200, [good, { name: 'No id' }]),
        'an empty id': json(200, [good, { id: '' }]),
        'an id that is not a string': json(200, [good, { id: 7 }]),
        'a null row': json(200, [good, null]),
        'a repeated id': json(200, [good, { id: 'tenant-other' }, good]),
    };
    for (const [label, answer] of Object.entries(cases)) {
        list = answer;
        const r = await read();
        assert.equal(r.status, 502, label);
        assert.equal(r.json.code, 'TENANT_LIST_FAILED', label);
        assert.equal(r.json.tenants, undefined, label);
    }
    assert.deepEqual(audits, []);
});

test('an account that is not an MSP account is refused by name, and a change of account counts at once', async () => {
    tenant();
    assert.equal((await read()).status, 200);
    msp = json(200, { name: 'not activated' });
    const refused = await read();
    assert.equal(refused.status, 403);
    assert.equal(refused.json.code, 'NOT_MSP_ACCOUNT');
    msp = json(200, { activated_at: '2026-01-01T00:00:00Z' });
    assert.equal((await read()).status, 200);
});

test('a public read neither uses nor changes the MSP status the screens keep', async () => {
    nb.bustMspCache();
    assert.equal((await nb.getMspStatus()).available, true);
    msp = json(403, { message: 'forbidden' });
    assert.equal((await read()).json.code, 'NOT_MSP_ACCOUNT');
    assert.equal((await nb.getMspStatus()).available, true);
});

test('an unreadable MSP status, or no NetBird connection, is a failed list and not "not an MSP account"', async () => {
    msp = json(500, { message: 'internal error' });
    assert.equal((await read()).json.code, 'TENANT_LIST_FAILED');
    const { url } = nb._nbApi;
    nb._nbApi.url = '';
    try {
        const r = await read();
        assert.equal(r.status, 502);
        assert.equal(r.json.code, 'TENANT_LIST_FAILED');
    } finally { nb._nbApi.url = url; }
});

test('a missing or malformed count makes the whole usage null and leaves the plan', async () => {
    const bad = { missing: undefined, null: null, string: '3', negative: -1, fraction: 1.5, boolean: true, 'too large': 2 ** 53 };
    for (const field of Object.keys(USAGE)) {
        for (const value of Object.values(bad)) billing.set(tenant(), { usage: json(200, { ...USAGE, [field]: value }) });
    }
    const r = await read();
    assert.equal(r.json.tenants.length, Object.keys(USAGE).length * Object.keys(bad).length);
    for (const t of r.json.tenants) {
        assert.equal(t.usage, null);
        assert.deepEqual(t.plan, { tier: 'business' });
    }
});

test('a real 0 stays 0', async () => {
    billing.set(tenant(), { usage: json(200, { active_users: 0, total_users: 0, active_peers: 0, total_peers: 0 }) });
    assert.deepEqual((await readOne()).usage, { activeUsers: 0, totalUsers: 0, activePeers: 0, totalPeers: 0 });
});

test('usage and plan fail independently, and a failed status counts even with a valid body', async () => {
    billing.set(tenant(), { usage: json(500, USAGE) });
    billing.set(tenant(), { subscription: json(404, { plan_tier: 'business' }) });
    const [noUsage, noPlan] = (await read()).json.tenants;
    assert.equal(noUsage.usage, null);
    assert.deepEqual(noUsage.plan, { tier: 'business' });
    assert.deepEqual(noPlan.usage, USAGE_OUT);
    assert.equal(noPlan.plan, null);
});

test('an empty plan tier is the free plan; an absent or malformed one is null', async () => {
    for (const body of [{ plan_tier: '' }, {}, { plan_tier: null }, { plan_tier: 4 }, null]) billing.set(tenant(), { subscription: json(200, body) });
    assert.deepEqual((await read()).json.tenants.map((t) => t.plan), [{ tier: 'free' }, null, null, null, null]);
});

test("a token of another tenant or of the main account never supplies a tenant's figures", async () => {
    const other = tenant();
    tenant({}, { answersAs: other });
    tenant({}, { answersAs: MAIN });
    tenant({}, { token: null });
    const [right, ...wrong] = (await read()).json.tenants;
    assert.deepEqual(right.usage, USAGE_OUT);
    for (const t of wrong) assert.deepEqual([t.usage, t.plan], [null, null]);
    assert.equal(billingReads().length, 2);
});

test('the own-account rule and tenant mode each keep their own answer, whichever asked first', async () => {
    const other = tenant();
    for (const tenantModeFirst of [true, false]) {
        const id = tenant({}, { answersAs: other });
        const tenantMode = async () => assert.equal((await nb.runWithTenant(id, () => nb.netbirdReq('GET', '/api/groups'))).status, 200);
        const publicRead = async () => assert.equal((await read()).json.tenants.find((t) => t.id === id).usage, null);
        for (const step of tenantModeFirst ? [tenantMode, publicRead] : [publicRead, tenantMode]) await step();
    }
});

test('the very first call under the own-account rule is already refused for a token of another tenant', async () => {
    const id = tenant({}, { answersAs: tenant() });
    assert.notEqual(await nb.tenantAccessError(id, { ownAccountOnly: true }), '');
    assert.equal(await nb.tenantAccessError(id), '');
});

test('when the account check fails, usage and plan are both null and neither is read', async () => {
    tenant();
    accountAnswers = [json(500, { message: 'internal error' })];
    const t = await readOne();
    assert.deepEqual([t.usage, t.plan], [null, null]);
    assert.deepEqual(billingReads(), []);
});

test('a token that cannot be sent leaves only its own tenant without figures', async () => {
    tenant({}, { token: `${newToken()}\n${newToken()}` });
    tenant();
    const [broken, healthy] = (await read()).json.tenants;
    assert.deepEqual([broken.usage, broken.plan], [null, null]);
    assert.deepEqual(healthy.usage, USAGE_OUT);
});

test('an invited tenant is listed without figures and is not read, even with a stored token', async () => {
    const id = tenant({ status: 'invited' });
    const t = await readOne();
    assert.equal(t.id, id);
    assert.equal(t.status, 'invited');
    assert.deepEqual([t.usage, t.plan], [null, null]);
    assert.deepEqual(seen.filter((s) => s.account === id), []);
});

test('a name split inside a character on the network arrives whole', async () => {
    splitListAt = 'ש';
    tenant({ name: 'שלום' });
    assert.equal((await readOne()).name, 'שלום');
});

test('dates are ISO 8601 UTC; a missing, zero or unreadable date and missing texts are null', async () => {
    const dates = {
        '2026-01-02T03:04:05.123456789+02:00': '2026-01-02T01:04:05.123Z', '0001-01-01T00:00:00Z': null, '2026-01-02T03:04:05': null,
        '2026-13-45T00:00:00Z': null, yesterday: null, '': null,
    };
    for (const created_at of Object.keys(dates)) tenant({ created_at });
    tenant({ created_at: undefined, name: undefined, domain: '', status: null });
    const tenants = (await read()).json.tenants;
    assert.deepEqual(tenants.map((t) => t.createdAt), [...Object.values(dates), null]);
    const { name, domain, status } = tenants.at(-1);
    assert.deepEqual([name, domain, status], [null, null, null]);
});

test('only a key with the tenants:read scope reads the tenants', async () => {
    tenant();
    const without = await read(newKey(['remote-access:launch', 'remote-access:create-resource']));
    assert.equal(without.status, 403);
    assert.equal(without.json.code, 'SCOPE_MISSING');
    assert.equal((await read(null)).json.code, 'MISSING_KEY');
    assert.deepEqual(seen, []);
    assert.ok(Object.hasOwn(apiKeys.SCOPES, 'tenants:read'));
});

test('the per-key limit applies', async () => {
    const key = newKey();
    const statuses = await Promise.all(Array.from({ length: 31 }, () => read(key).then((r) => r.status)));
    assert.deepEqual([statuses.filter((s) => s === 200).length, statuses.filter((s) => s === 429).length], [30, 1]);
});

test('each read is recorded with its key and what was missing, within the time limit', async () => {
    billing.set(tenant(), { usage: json(500, {}) });
    tenant();
    const key = newKey();
    const keyId = keyRows.get(key.slice(0, 12)).id;
    await read(key);
    assert.deepEqual(audits, [{
        actor: `apikey:${keyId}`, action: 'tenant.usage_read', timeout: apiKeys.QUERY_TIMEOUT_MS,
        meta: { keyId, tenants: 2, withoutUsage: 1, withoutPlan: 0 },
    }]);
});

test('a read that cannot be recorded returns no tenants', async () => {
    tenant();
    failAudit = true;
    const r = await read();
    assert.equal(r.status, 503);
    assert.equal(r.json.code, 'AUDIT_FAILED');
    assert.equal(r.json.tenants, undefined);
});

test('the OpenAPI document describes the endpoint and its nullable values', () => {
    const op = buildOpenApiSpec({}).paths['/api/v1/tenants'].get;
    assert.deepEqual(op.security, [{ bearerAuth: [] }]);
    const item = op.responses[200].content['application/json'].schema.properties.tenants.items;
    assert.deepEqual(item.required, ['id', 'name', 'domain', 'status', 'createdAt', 'plan', 'usage']);
    assert.ok(item.properties.usage.nullable && item.properties.plan.nullable);
    assert.match(op.responses[502].description, /TENANT_LIST_FAILED/);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');

for (const k of ['NETBIRD_API_URL', 'NETBIRD_API_TOKEN']) delete process.env[k];

const store = new Map();
const order = [];
let staleCandidates = null;
const suRows = () => [...store].filter(([k]) => k.startsWith('msp_tenant_su:')).map(([key, value]) => ({ key, value }));
const core = require('../lib/core');
core.getSetting = async (k) => store.get(k) ?? null;
core.setSetting = async (k, v) => { order.push(['set', k]); store.set(k, String(v)); };
core.pool.query = async (sql, params = []) => {
    if (/LIKE 'msp_tenant_su:%'/.test(sql)) return { rows: staleCandidates || suRows() };
    if (/LIKE 'msp_tenant_token:%'/.test(sql)) return { rows: [{ key: 'msp_provisioning_token', value: PROV }] };
    if (/^DELETE FROM app_settings WHERE key = ANY/.test(sql)) {
        for (const k of params[0]) { order.push(['delete', k]); store.delete(k); }
    }
    return { rows: [] };
};
core.pool.connect = async () => {
    const staged = [];
    return {
        query: async (sql, params = []) => {
            if (sql === 'COMMIT') for (const [k, v] of staged.splice(0)) { order.push(['set', k]); store.set(k, v); }
            else if (/^INSERT INTO app_settings/.test(sql)) staged.push([params[0], params[1]]);
            return { rows: [] };
        },
        release() { },
    };
};
const PROV = crypto.randomBytes(16).toString('hex');
const NEW_PLAIN = crypto.randomBytes(16).toString('hex');

const nb = require('../lib/netbird');
nb.netbirdApiConfigured = () => true;
let deleteStatus = 200;
let tokensListed = true;
let createUserAnswer = null;
let issueAnswer = null;
const calls = [];
nb.netbirdGet = async (p) => {
    calls.push(['GET', p]);
    if (p === '/api/users?service_user=true') return createUserAnswer ? [] : [{ id: 'su1', name: 'NetBird Control', is_service_user: true }];
    if (p === '/api/users/su1/tokens') order.push(['list', p]);
    if (p === '/api/users/su1/tokens') return tokensListed ? [{ id: 'old1' }, { id: 'new1' }] : null;
    return [];
};
nb.netbirdPost = async (p) => {
    calls.push(['POST', p]);
    if (p === '/api/users') return createUserAnswer;
    if (p === '/api/users/su1/tokens') return issueAnswer || { status: 200, body: { plain_token: NEW_PLAIN, personal_access_token: { id: 'new1' } } };
    return { status: 200, body: {} };
};
nb.netbirdReq = async (method, p) => { calls.push([method, p]); order.push([method, p]); return { status: deleteStatus }; };

const db = require('../db');
const recordOf = (id) => JSON.parse(store.get(`msp_tenant_su:${id}`));
const due = (id) => suRows().filter((r) => r.key === `msp_tenant_su:${id}`);

test('the new tenant token is stored before the old one is revoked', async () => {
    await nb.loadTenantTokens();
    order.length = 0;
    await db.provisionTenantServiceUser('tenant-a');
    const stored = order.findIndex(([op, k]) => op === 'set' && k === 'msp_tenant_token:tenant-a');
    const revoked = order.findIndex(([op, p]) => op === 'DELETE' && p === '/api/users/su1/tokens/old1');
    assert.ok(stored >= 0 && revoked > stored, JSON.stringify(order));
    assert.deepEqual(recordOf('tenant-a').pendingRevoke, []);
});

test('a new tenant token is stored before anything else is asked of NetBird', async () => {
    order.length = 0;
    await db.provisionTenantServiceUser('tenant-k');
    const stored = order.findIndex(([op, k]) => op === 'set' && k === 'msp_tenant_token:tenant-k');
    const listed = order.findIndex(([op]) => op === 'list');
    assert.ok(stored >= 0 && listed > stored, JSON.stringify(order));
    assert.equal(recordOf('tenant-k').tokensUnlisted, undefined);
});

test('an old token whose revoke failed stays recorded, and the rotation job comes back for it', async () => {
    deleteStatus = 503;
    await db.provisionTenantServiceUser('tenant-b');
    assert.deepEqual(recordOf('tenant-b').pendingRevoke, ['old1']);
    deleteStatus = 200;
    order.length = 0;
    assert.deepEqual(await db.rotateTenantTokens(), { rotated: 1 });
    assert.ok(order.some(([op, p]) => op === 'DELETE' && p === '/api/users/su1/tokens/old1'));
    assert.deepEqual(recordOf('tenant-b').pendingRevoke, []);
});

test('a token list NetBird does not return keeps the new token and brings the rotation back', async () => {
    tokensListed = false;
    await assert.rejects(db.provisionTenantServiceUser('tenant-c'), /did not list the old tokens/);
    assert.ok(store.get('msp_tenant_token:tenant-c') === NEW_PLAIN, 'the new token is stored');
    assert.equal(recordOf('tenant-c').tokensUnlisted, true);
    tokensListed = true;
    order.length = 0;
    await db.rotateTenantTokens().catch(() => { });
    assert.ok(order.some(([op, p]) => op === 'DELETE' && p === '/api/users/su1/tokens/old1'));
    assert.equal(recordOf('tenant-c').tokensUnlisted, undefined);
});

test('an old token whose revoke got no answer stays recorded for the next rotation', async () => {
    tokensListed = true;
    deleteStatus = 0;
    await db.provisionTenantServiceUser('tenant-d');
    assert.deepEqual(recordOf('tenant-d').pendingRevoke, ['old1']);
    deleteStatus = 200;
});

test('the rotation skips a tenant whose token was cleared after the job read its candidates', async () => {
    deleteStatus = 503;
    await db.provisionTenantServiceUser('tenant-e');
    deleteStatus = 200;
    staleCandidates = due('tenant-e');
    assert.deepEqual(await db.setMspTenantToken('tenant-e', ''), { hasApiToken: false });
    calls.length = 0;
    order.length = 0;
    try {
        assert.deepEqual(await db.rotateTenantTokens(), { rotated: 0 });
    } finally {
        staleCandidates = null;
    }
    assert.deepEqual(calls, []);
    assert.deepEqual(order, []);
    assert.deepEqual(['msp_tenant_token:tenant-e', 'msp_tenant_su:tenant-e'].filter((k) => store.has(k)), []);
    assert.equal(nb.hasTenantToken('tenant-e'), false);
});

test('the rotation skips a tenant that was deleted after the job read its candidates', async () => {
    deleteStatus = 503;
    await db.provisionTenantServiceUser('tenant-h');
    deleteStatus = 200;
    staleCandidates = due('tenant-h');
    assert.deepEqual(await db.deleteMspTenant('tenant-h'), { ok: true, cleaned: true });
    calls.length = 0;
    order.length = 0;
    try {
        assert.deepEqual(await db.rotateTenantTokens(), { rotated: 0 });
    } finally {
        staleCandidates = null;
    }
    assert.deepEqual(calls, []);
    assert.deepEqual(order, []);
    assert.deepEqual(['msp_tenant_token:tenant-h', 'msp_tenant_su:tenant-h'].filter((k) => store.has(k)), []);
    assert.equal(nb.hasTenantToken('tenant-h'), false);
});

test('the rotation skips a tenant that a manual rotation already fixed', async () => {
    deleteStatus = 503;
    await db.provisionTenantServiceUser('tenant-f');
    staleCandidates = due('tenant-f');
    deleteStatus = 200;
    await db.provisionTenantServiceUser('tenant-f');
    assert.deepEqual(recordOf('tenant-f').pendingRevoke, []);
    calls.length = 0;
    try {
        assert.deepEqual(await db.rotateTenantTokens(), { rotated: 0 });
    } finally {
        staleCandidates = null;
    }
    assert.deepEqual(calls, []);
});

test('a failed provisioning answer is reported by its HTTP status only', async () => {
    const secret = crypto.randomBytes(16).toString('hex');
    const answer = { status: 500, body: { message: secret, error: secret, plain_token: secret }, raw: JSON.stringify({ message: secret }), error: secret };
    try {
        createUserAnswer = answer;
        const created = await db.provisionTenantServiceUser('tenant-g').then(() => null, (e) => e.message);
        assert.ok(created === 'Failed to create the tenant service user (HTTP 500)', 'the create error names the HTTP status only');
        createUserAnswer = null;
        issueAnswer = answer;
        const issued = await db.provisionTenantServiceUser('tenant-g').then(() => null, (e) => e.message);
        assert.ok(issued === 'Failed to issue the tenant token (HTTP 500)', 'the issue error names the HTTP status only');
    } finally {
        createUserAnswer = null;
        issueAnswer = null;
    }
    assert.deepEqual(['msp_tenant_token:tenant-g', 'msp_tenant_su:tenant-g'].filter((k) => store.has(k)), []);
});

test('without a provisioning token the rotation skips a tenant cleared since it read its candidates', async () => {
    deleteStatus = 503;
    await db.provisionTenantServiceUser('tenant-i');
    await db.provisionTenantServiceUser('tenant-j');
    deleteStatus = 200;
    await db.setMspTenantToken('tenant-i', '');
    calls.length = 0;
    nb.setMspProvisioningTokenInMemory('');
    try {
        staleCandidates = [{ key: 'msp_tenant_su:tenant-i', value: JSON.stringify({ pendingRevoke: ['old1'] }) }];
        assert.deepEqual(await db.rotateTenantTokens(), { rotated: 0 });
        staleCandidates = due('tenant-j');
        await assert.rejects(db.rotateTenantTokens(), (e) => e.message === 'Tenant token rotation failed for 1/1: tenant-j: No MSP provisioning token is configured (Settings - NetBird API).');
        await assert.rejects(db.provisionTenantServiceUser('tenant-i'), (e) => e.message === 'No MSP provisioning token is configured (Settings - NetBird API).');
    } finally {
        staleCandidates = null;
        nb.setMspProvisioningTokenInMemory(PROV);
        await db.setMspTenantToken('tenant-j', '');
    }
    assert.deepEqual(calls, []);
});

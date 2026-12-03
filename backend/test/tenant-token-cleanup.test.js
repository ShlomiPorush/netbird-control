const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');

for (const k of ['NETBIRD_API_URL', 'NETBIRD_API_TOKEN']) delete process.env[k];

const store = new Map();
let failCleanup = false;
const core = require('../lib/core');
core.getSetting = async (k) => store.get(k) ?? null;
core.setSetting = async (k, v) => { store.set(k, String(v)); };
core.pool.query = async (sql, params = []) => {
    if (/^DELETE FROM app_settings WHERE key = ANY/.test(sql)) {
        if (failCleanup) throw new Error('the database connection was lost');
        for (const k of params[0]) store.delete(k);
    }
    return { rows: [] };
};
core.pool.connect = async () => {
    const staged = [];
    return {
        query: async (sql, params = []) => {
            if (sql === 'COMMIT') for (const [k, v] of staged.splice(0)) store.set(k, v);
            else if (/^INSERT INTO app_settings/.test(sql)) staged.push([params[0], params[1]]);
            return { rows: [] };
        },
        release() { },
    };
};

const nb = require('../lib/netbird');
nb.netbirdApiConfigured = () => true;
const switcher = ['a', 'b', 'c', 'd'].map((x) => ({ id: `tenant-${x}`, account_id: `acct-${x}`, name: x }));
const sent = [];
let answer = { status: 200, body: {} };
nb.netbirdGet = async (p) => { sent.push(['GET', p]); return p === '/api/integrations/msp/switcher' ? switcher : []; };
nb.netbirdReq = async (method, p) => { sent.push([method, p]); return answer; };
nb.netbirdPost = async (p) => { sent.push(['POST', p]); return answer; };

const db = require('../db');
const token = () => crypto.randomBytes(24).toString('hex');
const keysOf = (id) => [`msp_tenant_token:${id}`, `msp_tenant_su:${id}`].filter((k) => store.has(k));
const bothKeys = (id) => [`msp_tenant_token:${id}`, `msp_tenant_su:${id}`];
const inMemory = (...ids) => ids.map((id) => nb.hasTenantToken(id));
const link = (id, value) => db.setMspTenantToken(id, value, { userId: 'su1', name: 'NetBird Control', pendingRevoke: [] });

test('a confirmed delete removes the token, the service user record and only this tenant ids from memory', async () => {
    const shared = token();
    await link('tenant-a', shared);
    await link('tenant-b', shared);
    assert.deepEqual(inMemory('tenant-a', 'acct-a', 'tenant-b', 'acct-b'), [true, true, true, true]);
    answer = { status: 200, body: {} };
    assert.deepEqual(await db.deleteMspTenant('tenant-a'), { ok: true, cleaned: true });
    assert.deepEqual(keysOf('tenant-a'), []);
    assert.deepEqual(keysOf('tenant-b'), bothKeys('tenant-b'));
    assert.deepEqual(inMemory('tenant-a', 'acct-a', 'tenant-b', 'acct-b'), [false, false, true, true]);
});

test('a delete NetBird did not confirm keeps the token and the service user record', async () => {
    await link('tenant-c', token());
    for (const failed of [{ status: 0, error: 'timeout' }, { status: 500, body: { message: 'internal error' } }, { status: 404, body: { message: 'not found' } }]) {
        answer = failed;
        await assert.rejects(db.deleteMspTenant('tenant-c'), /Failed to delete tenant/, `status ${failed.status}`);
        assert.deepEqual(keysOf('tenant-c'), bothKeys('tenant-c'), `status ${failed.status}`);
        assert.deepEqual(inMemory('tenant-c', 'acct-c'), [true, true], `status ${failed.status}`);
    }
});

test('a local cleanup failure after a confirmed delete still answers success, marked as not cleaned', async () => {
    answer = { status: 200, body: {} };
    failCleanup = true;
    try {
        assert.deepEqual(await db.deleteMspTenant('tenant-c'), { ok: true, cleaned: false });
    } finally {
        failCleanup = false;
    }
    assert.deepEqual(keysOf('tenant-c'), bothKeys('tenant-c'));
});

test('Clear Token removes the token and the service user record, without asking NetBird', async () => {
    const shared = token();
    await link('tenant-d', shared);
    await link('tenant-b', shared);
    sent.length = 0;
    assert.deepEqual(await db.setMspTenantToken('tenant-d', ''), { hasApiToken: false });
    assert.deepEqual(sent, []);
    assert.deepEqual(keysOf('tenant-d'), []);
    assert.deepEqual(keysOf('tenant-b'), bothKeys('tenant-b'));
    assert.deepEqual(inMemory('tenant-d', 'acct-d', 'tenant-b', 'acct-b'), [false, false, true, true]);
});

test('a manual token save with a value keeps the service user record', async () => {
    assert.deepEqual(await db.setMspTenantToken('tenant-b', token()), { hasApiToken: true });
    assert.deepEqual(keysOf('tenant-b'), bothKeys('tenant-b'));
    assert.deepEqual(inMemory('tenant-b', 'acct-b'), [true, true]);
});

test('domain verification counts only a 2xx answer as verified', async () => {
    answer = { status: 0, error: 'timeout' };
    await assert.rejects(db.verifyMspTenantDomain('tenant-b'), /Verification failed/);
    answer = { status: 500, body: { message: 'internal error' } };
    await assert.rejects(db.verifyMspTenantDomain('tenant-b'), /Verification failed/);
    answer = { status: 400, body: { message: 'not verified', dns_challenge: 'challenge-1' } };
    assert.deepEqual(await db.verifyMspTenantDomain('tenant-b'), { verified: false, dnsChallenge: 'challenge-1' });
    answer = { status: 200, body: {} };
    assert.deepEqual(await db.verifyMspTenantDomain('tenant-b'), { verified: true });
});

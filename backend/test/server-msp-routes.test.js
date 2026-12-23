const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { ssoServer } = require('./helpers/sso-server');

const h = ssoServer();
const audits = [];
const tokenSaves = [];
let digestOutcome = async () => ({ telegram: false, emails: 0 });
let deleteOutcome = { ok: true, cleaned: true };
let realTokenSave = false;
let failSettingWrites = false;

before(async () => {
    await h.start({
        env: { NETBIRD_READONLY: '' },
        beforeRequire(db) {
            const core = require('../lib/core');
            core.pool.query = async () => ({ rows: [], rowCount: 0 });
            core.pool.connect = async () => ({
                query: async (sql, params) => {
                    if (failSettingWrites && /^INSERT INTO app_settings/.test(sql)) throw new Error('connection terminated unexpectedly');
                    return core.pool.query(sql, params);
                },
                release() { },
            });
            const saveTenantToken = db.setMspTenantToken;
            Object.assign(db, {
                resolveViewer: async (sub) => ({ user_id: sub, email: `${sub}@example.com`, name: sub, role: 'admin', auto_groups: [] }),
                isActiveDelegate: async () => false,
                recordAudit: async (entry) => { audits.push(entry); },
                setMspTenantToken: async (id, token) => {
                    if (realTokenSave) return saveTenantToken(id, token);
                    tokenSaves.push({ id, cleared: token === '' });
                    return { hasApiToken: token !== '' };
                },
                sendMspDigest: (opts) => digestOutcome(opts),
                deleteMspTenant: async () => deleteOutcome,
            });
        },
    });
});
after(() => h.stop());

const admin = (method, path, body) => h.call('admin-user', method, path, body);
const answer = (path, status, body) => { h.netbird.answers[path] = () => ({ status, body }); };

test('the MSP status answers 500 when NetBird fails, and a 404 means not available', async () => {
    answer('/api/integrations/msp', 503, { message: 'unavailable' });
    const failed = await admin('GET', '/api/msp/status');
    assert.equal(failed.status, 500, failed.text);
    answer('/api/integrations/msp', 404, { message: 'not found' });
    const off = await admin('GET', '/api/msp/status');
    assert.equal(off.status, 200, off.text);
    assert.equal(off.json.available, false);
});

test('the tenant list and the fleet report answer 500 when NetBird fails or answers no list', async () => {
    for (const [status, body] of [[500, { message: 'internal error' }], [200, { message: 'not a list' }]]) {
        answer('/api/integrations/msp/tenants', status, body);
        for (const path of ['/api/msp/tenants', '/api/msp/fleet-report']) {
            const r = await admin('GET', path);
            assert.equal(r.status, 500, `${path} with HTTP ${status}: ${r.text}`);
        }
    }
    answer('/api/integrations/msp/tenants', 200, []);
    assert.deepEqual((await admin('GET', '/api/msp/tenants')).json, []);
    assert.deepEqual((await admin('GET', '/api/msp/fleet-report')).json.tenants, []);
});

test('the tenant token route needs a string, and only an empty string clears', async () => {
    tokenSaves.length = 0;
    for (const body of [{}, { token: null }, { token: 42 }, { token: ['x'] }, { token: '   ' }]) {
        const r = await admin('PUT', '/api/msp/tenants/tenant-1/token', body);
        assert.equal(r.status, 400, JSON.stringify(body));
        assert.equal(r.json.error, 'Send token as a string; an empty string clears it.');
    }
    assert.deepEqual(tokenSaves, []);
    const cleared = await admin('PUT', '/api/msp/tenants/tenant-1/token', { token: '' });
    assert.equal(cleared.status, 200, cleared.text);
    const value = crypto.randomBytes(24).toString('hex');
    audits.length = 0;
    const logged = [];
    const consoleBefore = { log: console.log, warn: console.warn, error: console.error };
    for (const level of Object.keys(consoleBefore)) console[level] = (...args) => { logged.push(args.map(String).join(' ')); };
    let saved;
    try {
        saved = await admin('PUT', '/api/msp/tenants/tenant-1/token', { token: value });
    } finally {
        Object.assign(console, consoleBefore);
    }
    assert.ok(saved.status === 200, 'saving a tenant token answers 200');
    assert.ok(!saved.text.includes(value), 'the response does not hold the token');
    assert.ok(!logged.some((line) => line.includes(value)), 'no log line holds the token');
    assert.ok(audits.some((a) => a.action === 'tenant.token'), 'the token save is audited');
    assert.ok(!audits.some((a) => JSON.stringify(a.meta ?? null).includes(value)), 'no audit meta holds the token');
    assert.deepEqual(tokenSaves, [{ id: 'tenant-1', cleared: true }, { id: 'tenant-1', cleared: false }]);
});

test('a failed tenant token save keeps the token out of the response, the logs and the audit', async () => {
    const value = crypto.randomBytes(24).toString('hex');
    audits.length = 0;
    const logged = [];
    const consoleBefore = { log: console.log, warn: console.warn, error: console.error };
    for (const level of Object.keys(consoleBefore)) console[level] = (...args) => { logged.push(args.map(String).join(' ')); };
    realTokenSave = true;
    failSettingWrites = true;
    let accountReads = 0;
    h.netbird.answers['/api/accounts'] = () => ({ status: 200, body: [{ id: accountReads++ ? 'tenant-1' : 'account-main' }] });
    let failed;
    try {
        failed = await admin('PUT', '/api/msp/tenants/tenant-1/token', { token: value });
    } finally {
        realTokenSave = false;
        failSettingWrites = false;
        delete h.netbird.answers['/api/accounts'];
        Object.assign(console, consoleBefore);
    }
    assert.ok(failed.status === 500, 'a failed token save answers 500');
    assert.ok(failed.json && failed.json.error === 'connection terminated unexpectedly', 'the save fails at the settings write');
    assert.ok(logged.length > 0, 'the failure is logged');
    assert.ok(!failed.text.includes(value), 'the response does not hold the token');
    assert.ok(!logged.some((line) => line.includes(value)), 'no log line holds the token');
    assert.ok(!audits.some((a) => JSON.stringify(a).includes(value)), 'no audit entry holds the token');
});

test('a tenant delete records in the audit whether the local cleanup ran', async () => {
    for (const cleaned of [true, false]) {
        deleteOutcome = { ok: true, cleaned };
        audits.length = 0;
        const r = await admin('DELETE', '/api/msp/tenants/tenant-1');
        assert.equal(r.status, 200, r.text);
        const entry = audits.find((a) => a.action === 'tenant.delete');
        assert.deepEqual(entry && entry.meta, { cleaned });
    }
});

test('a digest that reaches no recipient answers 502 with its code, other failures stay 500', async () => {
    const text = 'The MSP digest reached no recipient. Check the Telegram and SMTP settings.';
    digestOutcome = async () => { throw Object.assign(new Error(text), { code: 'digest_no_recipient' }); };
    const none = await admin('POST', '/api/msp-digest/send');
    assert.equal(none.status, 502, none.text);
    assert.deepEqual(none.json, { error: text, code: 'digest_no_recipient' });
    digestOutcome = async () => { throw new Error('something else'); };
    const other = await admin('POST', '/api/msp-digest/send');
    assert.equal(other.status, 500, other.text);
    assert.deepEqual(other.json, { error: 'Internal server error' });
    digestOutcome = async () => ({ telegram: false, emails: 0 });
    const nothing = await admin('POST', '/api/msp-digest/send');
    assert.deepEqual(nothing.json, { telegram: false, emails: 0 });
});

test('saving the digest answers the normalized config', async () => {
    const r = await admin('PUT', '/api/msp-digest', { enabled: 1, day: '9', hour: -3, telegram: false, emails: [' ops@example.com ', 'ops@example.com', 'not-an-email'] });
    assert.equal(r.status, 200, r.text);
    assert.deepEqual(r.json, { enabled: true, day: 6, hour: 0, telegram: false, emails: ['ops@example.com'] });
});

const test = require('node:test');
const assert = require('node:assert/strict');

for (const k of ['NETBIRD_API_URL', 'NETBIRD_API_TOKEN']) delete process.env[k];

const settings = new Map();
const core = require('../lib/core');
core.getSetting = async (k) => settings.get(k) ?? null;
core.setSetting = async (k, v) => { settings.set(k, String(v)); };
core.pool.query = async () => ({ rows: [] });

const TENANTS_PATH = '/api/integrations/msp/tenants';
const nb = require('../lib/netbird');
let apiConfigured = true;
nb.netbirdApiConfigured = () => apiConfigured;
const reads = [];
let tolerantList = [{ id: 'tenant-1', name: 'One', status: 'active' }];
let strictAnswer = { status: 500, body: { message: 'internal error' } };
nb.netbirdGet = async (p) => { reads.push(`GET ${p}`); return p === TENANTS_PATH ? tolerantList : []; };
nb.netbirdReq = async (method, p) => { reads.push(`${method} ${p} (strict)`); return strictAnswer; };

const tg = require('../lib/telegram');
let telegramEnabled = false;
let telegramSends = null;
tg.getTelegramConfig = () => ({ enabled: telegramEnabled, categories: {} });
tg.sendTelegram = async () => telegramSends;

const db = require('../db');

test('a strict tenant list throws on no answer, a failed answer or a body that is not a list', async () => {
    for (const answer of [
        { status: 0, error: 'timeout' },
        { status: 429, body: { message: 'too many requests' } },
        { status: 500, body: { message: 'internal error' } },
        { status: 200, body: { message: 'not a list' } },
        { status: 200, body: null },
    ]) {
        strictAnswer = answer;
        await assert.rejects(db.listMspTenants({ strict: true }), /did not return the tenant list/, `HTTP ${answer.status}`);
        await assert.rejects(db.getFleetReport({ strict: true }), /did not return the tenant list/, `HTTP ${answer.status}`);
    }
    strictAnswer = { status: 200, body: [{ id: 'tenant-2', name: 'Two', status: 'active' }] };
    assert.deepEqual((await db.listMspTenants({ strict: true })).map((t) => t.id), ['tenant-2']);
});

test('a strict tenant list throws when the NetBird API is not configured', async () => {
    apiConfigured = false;
    reads.length = 0;
    try {
        await assert.rejects(db.listMspTenants({ strict: true }), /NetBird API is not configured/);
        await assert.rejects(db.getFleetReport({ strict: true }), /NetBird API is not configured/);
    } finally {
        apiConfigured = true;
    }
    assert.deepEqual(reads, []);
});

test('every other caller keeps the tolerant read', async () => {
    strictAnswer = { status: 500, body: { message: 'internal error' } };
    reads.length = 0;
    assert.deepEqual((await db.listMspTenants()).map((t) => t.id), ['tenant-1']);
    assert.deepEqual((await db.getFleetReport()).tenants.map((t) => t.id), ['tenant-1']);
    assert.ok((await db.listActiveTenantIds()).includes('tenant-1'));
    tolerantList = null;
    assert.deepEqual(await db.listMspTenants(), []);
    tolerantList = [{ id: 'tenant-1', name: 'One', status: 'active' }];
    assert.deepEqual(reads.filter((r) => r.endsWith('(strict)')), []);
});

test('a digest with no channel turned on returns before the fleet report is built', async () => {
    settings.set('msp_digest', JSON.stringify({ enabled: true, telegram: true, emails: ['ops@example.com'] }));
    telegramEnabled = false;
    reads.length = 0;
    assert.deepEqual(await db.sendMspDigest({ force: true }), { telegram: false, emails: 0 });
    assert.deepEqual(reads, []);
    assert.equal(settings.has('msp_digest_last'), false);
});

test('a digest that reaches no recipient fails with its own code', async () => {
    settings.set('msp_digest', JSON.stringify({ enabled: true, telegram: true, emails: [] }));
    telegramEnabled = true;
    telegramSends = null;
    await assert.rejects(db.sendMspDigest({ force: true }), (e) => e.code === 'digest_no_recipient' && /reached no recipient/.test(e.message));
});

test('the digest builds its report with the tolerant read', async () => {
    settings.set('msp_digest', JSON.stringify({ enabled: true, telegram: true, emails: [] }));
    telegramEnabled = true;
    telegramSends = { ok: true };
    strictAnswer = { status: 500, body: { message: 'internal error' } };
    reads.length = 0;
    assert.deepEqual(await db.sendMspDigest({ force: true }), { telegram: true, emails: 0 });
    assert.ok(reads.includes(`GET ${TENANTS_PATH}`));
    assert.deepEqual(reads.filter((r) => r.endsWith('(strict)')), []);
    telegramEnabled = false;
    telegramSends = null;
});

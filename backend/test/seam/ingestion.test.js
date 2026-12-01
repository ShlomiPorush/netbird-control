const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { seamSkipReason, createDatabase, cleanups } = require('../helpers/pg-test');
const { startFakeNetbird } = require('../helpers/fake-netbird');
const { startInstance } = require('../helpers/instances');

const APP = path.join(__dirname, 'scenarios', 'app.js');
const BASE_URL = 'https://app.example.com';
const STREAMING = 'GET /api/integrations/event-streaming';
const CHANNELS = 'GET /api/integrations/notifications/channels';
const TRAFFIC = 'GET /api/events/network-traffic';

const streaming = (url, enabled = true) => ({ status: 200, body: [{ id: 'es1', platform: 'generic_http', enabled, config: { url } }] });

async function setup(t, { quietFor = 13, baseUrl = BASE_URL } = {}) {
    const database = await createDatabase();
    const cleanup = cleanups(t);
    const nb = await startFakeNetbird(['a']);
    cleanup(async () => { await nb.close(); await database.drop(); });
    nb.state.fixed[STREAMING] = streaming(`${BASE_URL}/api/webhook`);
    nb.state.fixed[CHANNELS] = { status: 200, body: [] };
    const env = { ...database.env, ...nb.envFor('a'), BASE_URL: baseUrl };
    const a = await startInstance(env, APP, { name: 'A' });
    cleanup(() => a.stop());
    await a.call('init');
    await a.call('sql', { text: `UPDATE schema_migrations SET applied_at = NOW() - make_interval(hours => $1) WHERE id = 'm7'`, params: [quietFor] });
    const health = () => a.call('db', { fn: 'getIngestionHealth' });
    const probe = () => a.call('db', { fn: 'getNetbirdWebhookStatus' });
    const ageDelivery = (hours) => a.call('sql', { text: `UPDATE ingest_status SET at = NOW() - make_interval(hours => $1) WHERE tenant = '' AND kind = 'webhook'`, params: [hours] });
    return { nb, a, env, database, cleanup, health, probe, ageDelivery };
}

test('an enabled integration that never delivers warns after the threshold, a failing probe keeps the warning, and a delivery clears it', { skip: seamSkipReason() }, async (t) => {
    const { nb, a, health, probe } = await setup(t);
    let h = await health();
    assert.equal(h.webhook.silent, true);
    assert.equal(h.webhook.lastDeliveryAt, null);
    assert.deepEqual(h.problems.map((p) => p.kind), ['webhook_silent']);
    assert.ok(h.problems[0].hours >= 12);

    nb.state.fixed[STREAMING] = { status: 429, body: { message: 'slow down' } };
    const status = await probe();
    assert.equal(status.eventStreaming, null);
    h = await health();
    assert.equal(h.webhook.silent, true, 'a probe without an answer does not hide the warning');

    await a.call('db', { fn: 'noteWebhookDelivery' });
    h = await health();
    assert.equal(h.webhook.silent, false);
    assert.ok(h.webhook.lastDeliveryAt);
    assert.deepEqual(h.problems, []);
});

test('an old delivery warns even when the probe never answers, and a decisive disabled answer disarms', { skip: seamSkipReason() }, async (t) => {
    const { nb, a, health, probe, ageDelivery } = await setup(t);
    nb.state.fixed[STREAMING] = { status: 500, body: {} };
    await probe();
    await a.call('db', { fn: 'noteWebhookDelivery' });
    await ageDelivery(20);
    let h = await health();
    assert.equal(h.webhook.status, null);
    assert.equal(h.webhook.silent, true);

    nb.state.fixed[STREAMING] = streaming(`${BASE_URL}/api/webhook`, false);
    assert.equal((await probe()).eventStreaming.enabled, false);
    h = await health();
    assert.equal(h.webhook.silent, false);
});

test('a threshold of 0 never warns, and an invalid threshold changes nothing', { skip: seamSkipReason() }, async (t) => {
    const { a, health } = await setup(t);
    assert.equal((await a.call('db', { fn: 'getWebhookConfig' })).silenceHours, 12);
    for (const bad of ['abc', 169, -1, 1.5, '']) {
        await assert.rejects(a.call('db', { fn: 'setWebhookSilenceHours', args: [bad] }), /whole number/);
    }
    assert.equal((await a.call('db', { fn: 'getWebhookConfig' })).silenceHours, 12);
    assert.equal(await a.call('db', { fn: 'setWebhookSilenceHours', args: [0] }), 0);
    assert.equal((await health()).webhook.silent, false);
    assert.equal(await a.call('db', { fn: 'setWebhookSilenceHours', args: ['24'] }), 24);
    assert.equal((await health()).webhook.silent, false, '13 quiet hours is under 24');
    await a.call('sql', { text: `UPDATE app_settings SET value = 'garbage' WHERE key = 'webhook_silence_hours'` });
    assert.equal((await a.call('db', { fn: 'getWebhookConfig' })).silenceHours, 12);
});

test('an integration on another host is watched only after it delivered, and the path must match this account exactly', { skip: seamSkipReason() }, async (t) => {
    const { nb, a, health, probe, ageDelivery } = await setup(t);
    nb.state.fixed[STREAMING] = streaming('https://dev.example.com/api/webhook');
    let s = await probe();
    assert.deepEqual(s.eventStreaming, { configured: true, enabled: true, hostMatches: false });
    assert.equal((await health()).webhook.silent, false);
    await a.call('db', { fn: 'noteWebhookDelivery' });
    await ageDelivery(13);
    assert.equal((await health()).webhook.silent, true);

    nb.state.fixed[STREAMING] = streaming(`${BASE_URL}/api/webhook/`);
    assert.deepEqual((await probe()).eventStreaming, { configured: true, enabled: true, hostMatches: true });
    nb.state.fixed[STREAMING] = streaming(`${BASE_URL}/api/webhook/t/other`);
    assert.deepEqual((await probe()).eventStreaming, { configured: false, enabled: false, hostMatches: false });
    nb.state.fixed[STREAMING] = streaming(`${BASE_URL}/x/api/webhook`);
    assert.equal((await probe()).eventStreaming.configured, false);
});

test('without BASE_URL a matching path is this app, so a silent integration warns before any delivery', { skip: seamSkipReason() }, async (t) => {
    const { nb, health, probe } = await setup(t, { baseUrl: '' });
    nb.state.fixed[STREAMING] = streaming('https://anything.example.com/api/webhook');
    assert.deepEqual((await probe()).eventStreaming, { configured: true, enabled: true, hostMatches: true });
    assert.equal((await health()).webhook.silent, true);
});

test('the delivery time never moves back and a burst writes it once', { skip: seamSkipReason() }, async (t) => {
    const { a } = await setup(t);
    await a.call('db', { fn: 'noteWebhookDelivery' });
    await a.call('sql', { text: `UPDATE ingest_status SET at = NOW() + interval '1 hour' WHERE kind = 'webhook'` });
    const [before] = await a.call('sql', { text: `SELECT at FROM ingest_status WHERE kind = 'webhook'` });
    await Promise.all(Array.from({ length: 20 }, () => a.call('db', { fn: 'noteWebhookDelivery' })));
    const [after] = await a.call('sql', { text: `SELECT at FROM ingest_status WHERE kind = 'webhook'` });
    assert.equal(after.at, before.at);
});

test('deliveries are kept per account', { skip: seamSkipReason() }, async (t) => {
    const { a } = await setup(t);
    await a.call('dbIn', { tenant: 'tenant-a', fn: 'noteWebhookDelivery' });
    const rows = await a.call('sql', { text: `SELECT tenant FROM ingest_status WHERE kind = 'webhook'` });
    assert.deepEqual(rows, [{ tenant: 'tenant-a' }]);
    assert.equal((await a.call('db', { fn: 'getIngestionHealth' })).webhook.lastDeliveryAt, null);
});

test('a pull outcome is stored, read by another instance, raised only while the pull is on, and never overwritten by an older run', { skip: seamSkipReason() }, async (t) => {
    const { nb, a, env, cleanup, health } = await setup(t);
    await a.call('db', { fn: 'setTrafficPullConfig', args: [{ enabled: true }] });
    nb.state.fixed[TRAFFIC] = { status: 500, body: {} };
    await assert.rejects(a.call('db', { fn: 'syncTrafficEvents' }), /HTTP 500/);
    const b = await startInstance(env, APP, { name: 'B' });
    cleanup(() => b.stop());
    const fromB = await b.call('db', { fn: 'getTrafficPullStatus' });
    assert.match(fromB.lastError, /HTTP 500/);
    assert.ok(fromB.lastRunAt);
    assert.ok((await health()).problems.some((p) => p.kind === 'traffic_pull_error'));

    await a.call('db', { fn: 'setTrafficPullConfig', args: [{ enabled: false }] });
    assert.ok(!(await health()).problems.some((p) => p.kind === 'traffic_pull_error'));
    await a.call('db', { fn: 'setTrafficPullConfig', args: [{ enabled: true }] });
    assert.match((await a.call('db', { fn: 'getTrafficPullStatus' })).lastError, /HTTP 500/, 'the last run stays until the next run replaces it');

    nb.state.fixed[TRAFFIC] = { status: 200, body: { data: [], total_pages: 1 } };
    await a.call('db', { fn: 'syncTrafficEvents' });
    assert.equal((await a.call('db', { fn: 'getTrafficPullStatus' })).lastError, null);

    await a.call('sql', { text: `UPDATE ingest_status SET at = NOW() + interval '1 hour', outcome = 'error', error = 'newer' WHERE kind = 'traffic_pull'` });
    await a.call('db', { fn: 'syncTrafficEvents' });
    assert.equal((await a.call('db', { fn: 'getTrafficPullStatus' })).lastError, 'newer');
});

test('a pull keeps its own result when its status cannot be stored', { skip: seamSkipReason() }, async (t) => {
    const { nb, a } = await setup(t);
    await a.call('db', { fn: 'setTrafficPullConfig', args: [{ enabled: true }] });
    await a.call('sql', { text: 'DROP TABLE ingest_status' });
    nb.state.fixed[TRAFFIC] = { status: 200, body: { data: [], total_pages: 1 } };
    await a.call('db', { fn: 'syncTrafficEvents' });
    nb.state.fixed[TRAFFIC] = { status: 500, body: {} };
    await assert.rejects(a.call('db', { fn: 'syncTrafficEvents' }), /HTTP 500/);
});

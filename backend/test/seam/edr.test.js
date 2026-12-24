const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { seamSkipReason, createDatabase, cleanups } = require('../helpers/pg-test');
const { startFakeNetbird } = require('../helpers/fake-netbird');
const { startInstance } = require('../helpers/instances');

const APP = path.join(__dirname, 'scenarios', 'app.js');
const bypassCalls = (nb, who) => nb.log.filter((e) => e.method === 'POST' && /\/edr\/bypass$/.test(e.path) && (!who || e.who === who));

async function setup(t) {
    const database = await createDatabase();
    const cleanup = cleanups(t);
    const nb = await startFakeNetbird();
    cleanup(async () => { await nb.close(); await database.drop(); });
    nb.state.peers.push({ id: 'p1', name: 'phone', os: 'Android 14', approval_required: true, user_id: 'u1', groups: [] });
    const a = await startInstance({ ...database.env, ...nb.envFor('a') }, APP, { name: 'A' });
    const b = await startInstance({ ...database.env, ...nb.envFor('b') }, APP, { name: 'B' });
    cleanup(async () => { await a.stop(); await b.stop(); });
    await a.call('init');
    await b.call('init');
    await a.call('setLeader', { leader: true });
    await b.call('setLeader', { leader: false });
    await a.call('db', { fn: 'setEdrAutoBypassConfig', args: [{ enabled: true, rules: [{ os: 'android' }] }] });
    const lists = async () => {
        const rows = await a.call('sql', { text: `SELECT key, value FROM app_settings WHERE key IN ('edr_auto_bypass_applied', 'edr_auto_bypass_revoked')` });
        const get = (k) => JSON.parse((rows.find((r) => r.key === k) || { value: '[]' }).value);
        return { applied: get('edr_auto_bypass_applied'), revoked: get('edr_auto_bypass_revoked') };
    };
    return { nb, a, b, lists };
}

test('only the leader applies the automatic EDR bypass', { skip: seamSkipReason() }, async (t) => {
    const { nb, a, b, lists } = await setup(t);
    await b.call('refreshPeers');
    assert.equal(bypassCalls(nb, 'b').length, 0);
    await a.call('refreshPeers');
    assert.equal(bypassCalls(nb, 'a').length, 1);
    assert.deepEqual((await lists()).applied, ['p1']);
});

test('a revoke on the other instance while the leader applies the bypass is remembered', { skip: seamSkipReason() }, async (t) => {
    const { nb, a, b, lists } = await setup(t);
    const held = nb.hold('POST', /^\/api\/peers\/p1\/edr\/bypass$/, { who: 'a', when: 'after' });
    const applying = a.call('refreshPeers');
    await held.reached;
    const revoking = b.call('db', { fn: 'revokeBypassByHuman', args: ['p1'] });
    await new Promise((r) => setTimeout(r, 1000));
    held.release();
    await applying;
    assert.equal(await revoking, true);
    assert.deepEqual(await lists(), { applied: [], revoked: ['p1'] });
    assert.equal(nb.state.bypassed.has('p1'), false);
});

test('a bypass whose answer was lost stays recorded, so a later revoke is remembered', { skip: seamSkipReason() }, async (t) => {
    const { nb, a, b, lists } = await setup(t);
    const held = nb.hold('POST', /^\/api\/peers\/p1\/edr\/bypass$/, { who: 'a', when: 'after' });
    const applying = a.call('refreshPeers');
    await held.reached;
    held.release('drop');
    await applying;
    assert.deepEqual((await lists()).applied, ['p1']);
    assert.equal(await b.call('db', { fn: 'revokeBypassByHuman', args: ['p1'] }), true);
    assert.deepEqual((await lists()).revoked, ['p1']);
});

async function setupEnrollment(t) {
    const ctx = await setup(t);
    const { nb, a } = ctx;
    nb.state.peers[0] = { id: 'p0', name: 'server', os: 'Alpine', user_id: '', last_login: '2026-07-01T07:00:00Z', groups: [] };
    nb.state.users.push({ id: 'u1', name: 'Dana', email: 'dana@example.com', role: 'user', auto_groups: [] });
    await a.call('db', { fn: 'setSmtpConfig', args: [{ enabled: true, host: 'smtp.example.invalid' }] });
    await a.call('refreshUsers');
    await a.call('refreshPeers');
    const enroll = (id, os) => { nb.state.peers = [...nb.state.peers, { id, name: id, os, approval_required: true, disapproval_reason: 'DUPLICATE_MATCH', user_id: 'u1', last_login: '2026-12-22T19:46:14Z', groups: [] }]; };
    const blockedEmails = async () => (await a.call('sql', { text: `SELECT payload FROM outbox WHERE channel = 'compliance-email' ORDER BY id` })).map((r) => r.payload.device);
    let eventId = 100;
    const event = (message, peerId) => a.call('db', { fn: 'addAdminEvent', args: [{
        ID: ++eventId, type: 'activity', Message: message, Timestamp: '2026-12-22T19:46:14Z',
        target_id: peerId, InitiatorID: 'sys', meta: { platform: 'sentinelone', type: 'endpoint_management' }, schema_version: 2,
    }] });
    const denied = (peerId) => event('peer denied by integrated validator', peerId);
    const peerReads = () => nb.log.filter((e) => e.method === 'GET' && e.path === '/api/peers' && e.who === 'a').length;
    return { ...ctx, enroll, blockedEmails, event, denied, peerReads };
}

async function eventually(check, timeoutMs = 15000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        if (await check()) return true;
        await new Promise((r) => setTimeout(r, 200));
    }
    return false;
}

const PAST_THE_DENIAL_DELAY_MS = 6000;
const PEER_READS_PER_SYNC = 2;

test('a new device that a rule bypasses gets no blocked email, a device no rule covers still does', { skip: seamSkipReason() }, async (t) => {
    const { nb, a, enroll, blockedEmails } = await setupEnrollment(t);
    enroll('phone', 'Android 12');
    enroll('laptop', 'Windows 11');
    await a.call('refreshPeers');
    assert.equal(nb.state.bypassed.has('phone'), true);
    assert.deepEqual(await blockedEmails(), ['laptop']);
});

const approvedEmails = async (a) => (await a.call('sql', { text: `SELECT payload FROM outbox WHERE channel = 'auto-bypass-email' ORDER BY id` })).map((r) => r.payload);

test('the owner of a device that a rule bypasses gets one reconnect email', { skip: seamSkipReason() }, async (t) => {
    const { nb, a, enroll } = await setupEnrollment(t);
    enroll('phone', 'Android 12');
    enroll('laptop', 'Windows 11');
    enroll('kiosk', 'Android 14');
    nb.state.peers.find((p) => p.id === 'kiosk').user_id = '';
    await a.call('refreshPeers');
    await a.call('refreshPeers');
    assert.equal(nb.state.bypassed.has('kiosk'), true);
    assert.deepEqual(await approvedEmails(a), [{ userId: 'u1', device: 'phone' }]);
});

test('nothing is bypassed again or emailed while NetBird does not return the bypassed devices', { skip: seamSkipReason() }, async (t) => {
    const { nb, a, enroll } = await setupEnrollment(t);
    enroll('phone', 'Android 12');
    await a.call('refreshPeers');
    const calls = bypassCalls(nb).length;
    nb.state.fixed['GET /api/peers/edr/bypassed'] = { status: 500, body: { message: 'internal error' } };
    enroll('tablet', 'Android 15');
    await a.call('refreshPeers');
    assert.equal(bypassCalls(nb).length, calls);
    assert.deepEqual((await approvedEmails(a)).map((p) => p.device), ['phone']);
    delete nb.state.fixed['GET /api/peers/edr/bypassed'];
    await a.call('refreshPeers');
    assert.deepEqual((await approvedEmails(a)).map((p) => p.device), ['phone', 'tablet']);
});

test('no reconnect email while its switch is off, or for a device of a tenant', { skip: seamSkipReason() }, async (t) => {
    const { nb, a, enroll } = await setupEnrollment(t);
    await a.call('db', { fn: 'setSetting', args: ['auto_bypass_email', 'false'] });
    enroll('phone', 'Android 12');
    await a.call('refreshPeers');
    assert.equal(nb.state.bypassed.has('phone'), true);
    await a.call('db', { fn: 'setSetting', args: ['auto_bypass_email', 'true'] });
    await a.call('sql', { text: `INSERT INTO app_settings (key, value) VALUES ($1, $2)`, params: [`msp_tenant_token:${nb.tenant.id}`, nb.tenant.token] });
    await a.call('db', { fn: 'reloadConfigCaches', args: [] });
    await a.call('dbIn', { tenant: nb.tenant.id, fn: 'setEdrAutoBypassConfig', args: [{ enabled: true, rules: [{ os: 'android' }] }] });
    enroll('tablet', 'Android 15');
    await a.call('dbIn', { tenant: nb.tenant.id, fn: 'ensurePeersFresh' });
    assert.equal(nb.state.bypassed.has('tablet'), true);
    assert.deepEqual(await approvedEmails(a), []);
});

test('a timed bypass that ended and was applied again sends another reconnect email', { skip: seamSkipReason() }, async (t) => {
    const { nb, a, enroll } = await setupEnrollment(t);
    await a.call('db', { fn: 'setEdrAutoBypassConfig', args: [{ enabled: true, rules: [{ os: 'android', durationDays: 1 }] }] });
    enroll('phone', 'Android 12');
    await a.call('refreshPeers');
    await a.call('sql', { text: `UPDATE bypass_expirations SET expires_at = NOW() - interval '1 minute' WHERE peer_id = 'phone'` });
    await a.call('db', { fn: 'revokeExpiredBypasses', args: [] });
    assert.equal(nb.state.bypassed.has('phone'), false);
    await a.call('refreshPeers');
    assert.equal(nb.state.bypassed.has('phone'), true);
    assert.equal((await approvedEmails(a)).length, 2);
});

test('a device whose automatic bypass NetBird refused gets the blocked email', { skip: seamSkipReason() }, async (t) => {
    const { nb, a, enroll, blockedEmails } = await setupEnrollment(t);
    nb.state.fixed['POST /api/peers/phone/edr/bypass'] = { status: 400, body: { message: 'refused' } };
    enroll('phone', 'Android 12');
    await a.call('refreshPeers');
    assert.deepEqual(await blockedEmails(), ['phone']);
    assert.deepEqual(await approvedEmails(a), []);
});

test('a device NetBird bypassed gets no blocked email even when the answer was lost', { skip: seamSkipReason() }, async (t) => {
    const { nb, a, enroll, blockedEmails } = await setupEnrollment(t);
    enroll('phone', 'Android 12');
    const held = nb.hold('POST', /^\/api\/peers\/phone\/edr\/bypass$/, { who: 'a', when: 'after' });
    const syncing = a.call('refreshPeers');
    await held.reached;
    held.release('drop');
    await syncing;
    assert.equal(nb.state.bypassed.has('phone'), true);
    assert.deepEqual(await blockedEmails(), []);
});

test('denied events bypass new devices without waiting for the next sync, in one sync', { skip: seamSkipReason() }, async (t) => {
    const { nb, enroll, blockedEmails, denied, peerReads } = await setupEnrollment(t);
    const before = peerReads();
    enroll('phone', 'Android 12');
    enroll('tablet', 'Android 15');
    await denied('phone');
    await denied('tablet');
    assert.equal(await eventually(() => nb.state.bypassed.has('phone') && nb.state.bypassed.has('tablet')), true);
    await new Promise((r) => setTimeout(r, PAST_THE_DENIAL_DELAY_MS));
    assert.equal(peerReads() - before, PEER_READS_PER_SYNC);
    assert.deepEqual(await blockedEmails(), []);
});

test('a sign-in event of a blocked device sends the blocked email without waiting for the next sync', { skip: seamSkipReason() }, async (t) => {
    const { nb, a, enroll, blockedEmails, event } = await setupEnrollment(t);
    enroll('laptop', 'Windows 11');
    await a.call('refreshPeers');
    assert.deepEqual(await blockedEmails(), ['laptop']);
    nb.state.peers.find((p) => p.id === 'laptop').last_login = '2026-12-23T07:00:00Z';
    await event('user logged in peer', 'laptop');
    assert.equal(await eventually(async () => (await blockedEmails()).length === 2), true);
});

test('a device blocked soon after its sign-in was synced gets one blocked email', { skip: seamSkipReason() }, async (t) => {
    const { nb, a, enroll, blockedEmails, denied } = await setupEnrollment(t);
    enroll('laptop', 'Windows 11');
    const laptop = nb.state.peers.find((p) => p.id === 'laptop');
    Object.assign(laptop, { approval_required: false, last_login: new Date(Date.now() - 11 * 60000).toISOString() });
    await a.call('refreshPeers');
    assert.deepEqual(await blockedEmails(), []);
    laptop.approval_required = true;
    await denied('laptop');
    assert.equal(await eventually(async () => (await blockedEmails()).length === 1), true);
    await a.call('refreshPeers');
    assert.deepEqual(await blockedEmails(), ['laptop']);
});

test('a device blocked long after its sign-in gets no blocked email', { skip: seamSkipReason() }, async (t) => {
    const { nb, a, enroll, blockedEmails } = await setupEnrollment(t);
    enroll('laptop', 'Windows 11');
    const laptop = nb.state.peers.find((p) => p.id === 'laptop');
    Object.assign(laptop, { approval_required: false, last_login: new Date(Date.now() - 3600000).toISOString() });
    await a.call('refreshPeers');
    laptop.approval_required = true;
    await a.call('refreshPeers');
    assert.deepEqual(await blockedEmails(), []);
});

test('a denied event during a sync is followed by a fresh sync', { skip: seamSkipReason() }, async (t) => {
    const { nb, a, enroll, denied } = await setupEnrollment(t);
    const held = nb.hold('GET', /^\/api\/peers$/, { who: 'a', when: 'after' });
    const syncing = a.call('refreshPeers');
    await held.reached;
    enroll('phone', 'Android 12');
    await denied('phone');
    await new Promise((r) => setTimeout(r, PAST_THE_DENIAL_DELAY_MS));
    assert.equal(nb.state.bypassed.has('phone'), false);
    held.release();
    await syncing;
    assert.equal(await eventually(() => nb.state.bypassed.has('phone')), true);
});

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { seamSkipReason } = require('./helpers/pg-test');
const { activityServer, TENANT } = require('./helpers/activity-server');

const skip = seamSkipReason();
const s = activityServer();

const ALICE = 'oauth2|azure|alice';
const BOB = 'oauth2|azure|bob';
const DANA = 'oauth2|azure|dana';
const EVE = 'oauth2|azure|eve';
const WEB_CONNECTION = 'remote-access:web-connection';

let seq = 0;
const seeded = [];
async function addEvent(fields) {
    seq++;
    const row = { id: `ev-${seq}`, timestamp: new Date(Date.UTC(2026, 10, 20, 10, 0, seq)).toISOString(), message: 'TYPE_START', ...fields };
    const cols = Object.keys(row);
    await s.sql(`INSERT INTO events (${cols.join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')})`, cols.map((c) => row[c]));
    seeded.push(row);
    return row;
}
const db = { destination_id: 'peer-db', destination_name: 'db', destination_addr: '100.64.0.5:5432', destination_type: 'PEER', protocol: 6 };
const files = { destination_name: 'files.example', destination_addr: '[fd00::2]:443', destination_type: 'DOMAIN_RESOURCE', protocol: 6 };
const gateway = { source_type: 'BROWSER_GATEWAY', source_name: 'Browser Gateway', source_addr: '203.0.113.7:40000', destination_id: 'res-rdp', destination_name: 'rdp-host', destination_addr: '10.1.0.9:3389', destination_type: 'HOST_RESOURCE', protocol: 6 };

before(async () => {
    if (skip) return;
    await s.start();
    await addEvent({ ...db, flow_id: 'f1', user_id: ALICE, source_addr: '10.0.0.1:50001' });
    await addEvent({ ...db, flow_id: 'f1', user_id: ALICE, source_addr: '10.0.0.1:50001', message: 'TYPE_END' });
    await addEvent({ ...db, flow_id: 'f2', user_id: BOB, source_addr: '10.0.0.10:50002' });
    await addEvent({ ...files, flow_id: 'f3', user_id: ALICE, source_addr: '[fd00::1]:51820' });
    await addEvent({ ...files, flow_id: 'f4', user_id: BOB, source_addr: '[fd00::10]:51821' });
    await addEvent({ flow_id: 'f5', user_id: ALICE, source_id: 'peer-laptop', source_name: 'laptop', source_addr: '100.64.0.9:41000', destination_addr: null, protocol: 17 });
    await addEvent({ flow_id: 'f11', user_id: ALICE, source_id: 'peer-laptop', source_name: 'laptop', source_addr: '100.64.0.9:41001', destination_addr: '', protocol: 17 });
    await addEvent({ ...gateway, flow_id: 'f6', user_id: ALICE, reference: 'remote-access:rdp' });
    await addEvent({ ...gateway, flow_id: 'f6', user_id: ALICE, reference: 'remote-access:rdp', message: 'TYPE_END' });
    await addEvent({ ...gateway, flow_id: 'f7', user_id: BOB, reference: 'remote-access:rdp' });
    await addEvent({ ...gateway, flow_id: 'f8', user_id: ALICE, reference: WEB_CONNECTION });
    await addEvent({ ...gateway, flow_id: 'f9', user_id: ALICE, reference: 'remote-access:web' });
    await addEvent({ ...db, flow_id: 'f10', user_id: DANA, source_addr: '10.0.0.20:50003' });
    await s.sql(`INSERT INTO events (id, tenant, timestamp, message, flow_id, user_id, source_addr, destination_id, destination_addr, destination_type)
        VALUES ('tev-1', $1, '2026-11-20T11:00:00Z', 'TYPE_START', 'tf1', $2, '10.9.0.1:1000', 'tpeer', '100.70.0.1:22', 'PEER'),
               ('tev-2', $1, '2026-11-20T11:00:01Z', 'TYPE_START', 'tf2', $3, '10.9.0.2:1000', 'tpeer', '100.70.0.1:22', 'PEER')`, [TENANT, DANA, EVE]);
    await s.sql(`INSERT INTO users (tenant, user_id, display_name, email) VALUES
        ('', $1, 'Main Dana', 'dana@main.example'), ($2, $1, 'Tenant Dana', 'dana@tenant.example'), ('', $3, 'Main Eve', 'eve@main.example')`, [DANA, TENANT, EVE]);
});
after(async () => {
    if (skip) return;
    await s.stop();
});

const qs = (params) => new URLSearchParams(params).toString();
const logs = (sub, params = {}, opts) => s.get(sub, `/api/logs?${qs({ per_page: '200', ...params })}`, opts);
const summary = (sub, params = {}, opts) => s.get(sub, `/api/logs/summary?${qs({ per_page: '200', ...params })}`, opts);
const pairOf = (row) => ({ pair_source: row.pairSource, pair_destination: row.pairDestination });
const ok = (r) => { assert.equal(r.status, 200, r.text); return r.json; };

const flowsOf = (events) => new Set(events.map((e) => e.flow_id || e.id));

test('every summary row leads back to exactly its own connections and events through its pair keys', { skip }, async () => {
    const rows = ok(await summary('admin')).rows;
    assert.equal(rows.length, 9);
    assert.equal(new Set(rows.map((r) => `${r.pairSource}\n${r.pairDestination}`)).size, rows.length);
    for (const row of rows) {
        assert.match(row.pairSource, /^[kn]:/);
        assert.match(row.pairDestination, /^[kn]:/);
        const detailed = ok(await logs('admin', { ...pairOf(row), summary_scope: '1' }));
        const label = `${row.pairSource} -> ${row.pairDestination}`;
        assert.equal(detailed.total, row.connections, label);
        assert.equal(detailed.events.length, row.eventCount, label);
        const narrowed = ok(await summary('admin', pairOf(row)));
        assert.deepEqual(narrowed.rows.map((r) => [r.pairSource, r.pairDestination, r.connections, r.eventCount]),
            [[row.pairSource, row.pairDestination, row.connections, row.eventCount]], label);
    }
});

test('a pair key of 10.0.0.1 does not match its neighbour 10.0.0.10', { skip }, async () => {
    const rows = ok(await summary('admin')).rows;
    const one = rows.find((r) => r.sourceHost === '10.0.0.1');
    const ten = rows.find((r) => r.sourceHost === '10.0.0.10');
    assert.notEqual(one.pairSource, ten.pairSource);
    const events = ok(await logs('admin', pairOf(one))).events;
    assert.deepEqual(events.map((e) => e.source_addr), ['10.0.0.1:50001', '10.0.0.1:50001']);
    assert.deepEqual(ok(await logs('admin', pairOf(ten))).events.map((e) => e.source_addr), ['10.0.0.10:50002']);
});

test('an IPv6 source with a port pairs with its own address only', { skip }, async () => {
    const rows = ok(await summary('admin')).rows;
    const v6 = rows.find((r) => r.sourceHost === '[fd00::1]');
    assert.ok(v6, JSON.stringify(rows.map((r) => r.sourceHost)));
    assert.deepEqual(ok(await logs('admin', pairOf(v6))).events.map((e) => e.source_addr), ['[fd00::1]:51820']);
});

test('a missing and an empty destination address from one source stay two pairs', { skip }, async () => {
    const rows = ok(await summary('admin')).rows.filter((r) => r.sourceId === 'peer-laptop');
    assert.deepEqual(rows.map((r) => r.pairDestination).sort(), ['k:', 'n:']);
    assert.equal(rows[0].pairSource, rows[1].pairSource);
    const flowsOfPair = async (row) => ok(await logs('admin', pairOf(row))).events.map((e) => e.flow_id);
    assert.deepEqual(await flowsOfPair(rows.find((r) => r.pairDestination === 'n:')), ['f5']);
    assert.deepEqual(await flowsOfPair(rows.find((r) => r.pairDestination === 'k:')), ['f11']);
});

test('two Browser Gateway users behind one address get separate pairs', { skip }, async () => {
    const rows = ok(await summary('admin')).rows.filter((r) => r.sourceType === 'BROWSER_GATEWAY');
    assert.deepEqual(rows.map((r) => r.userId).sort(), [ALICE, BOB]);
    assert.notEqual(rows[0].pairSource, rows[1].pairSource);
    for (const row of rows) {
        const events = ok(await logs('admin', pairOf(row))).events;
        assert.ok(events.length > 0);
        assert.ok(events.every((e) => e.user_id === row.userId), row.userId);
    }
});

test("a restricted user's pair filter never returns another user's events", { skip }, async () => {
    const rows = ok(await summary('admin')).rows;
    const alicePairs = rows.filter((r) => r.userId === ALICE);
    assert.ok(alicePairs.length >= 3);
    for (const row of alicePairs) {
        assert.deepEqual(ok(await logs('bob', pairOf(row))).events, [], row.pairSource);
        assert.deepEqual(ok(await summary('bob', pairOf(row))).rows, [], row.pairSource);
        const own = ok(await logs('alice', pairOf(row))).events;
        assert.ok(own.length > 0 && own.every((e) => e.user_id === ALICE), row.pairSource);
    }
    const ten = rows.find((r) => r.sourceHost === '10.0.0.10');
    assert.deepEqual(ok(await logs('alice', pairOf(ten))).events, []);
});

test('pair_source and pair_destination are sent together or not at all', { skip }, async () => {
    for (const path of ['/api/logs', '/api/logs/summary']) {
        const refused = [
            'pair_source=k%3Ax', 'pair_destination=k%3Ax', 'pair_source=k%3Ax&pair_destination=',
            'pair_source=&pair_destination=', 'pair_source=k%3Ax&pair_source=k%3Ay&pair_destination=k%3Az',
            'pair_source=k%3Ax&pair_destination=k%3Ay&pair_destination=k%3Az',
        ];
        for (const query of refused) {
            const r = await s.get('admin', `${path}?${query}`);
            assert.equal(r.status, 400, `${path} ${query}`);
            assert.equal(r.json.error, 'Send pair_source and pair_destination together.');
        }
        assert.equal((await s.get('admin', path)).status, 200);
        assert.equal((await s.get('admin', `${path}?pair_source=k%3Ax&pair_destination=k%3Ay`)).status, 200);
    }
});

test('summary_scope drops Remote Browser web-connection rows and nothing else', { skip }, async () => {
    const all = ok(await logs('admin')).events.map((e) => e.id).sort();
    const scoped = ok(await logs('admin', { summary_scope: '1' })).events.map((e) => e.id).sort();
    const webConnection = seeded.filter((e) => e.reference === WEB_CONNECTION).map((e) => e.id);
    assert.equal(webConnection.length, 1);
    assert.deepEqual(all, seeded.map((e) => e.id).sort());
    assert.deepEqual(scoped, all.filter((id) => !webConnection.includes(id)));
    const gatewayAlice = ok(await summary('admin')).rows.find((r) => r.sourceType === 'BROWSER_GATEWAY' && r.userId === ALICE);
    assert.equal(ok(await logs('admin', { ...pairOf(gatewayAlice), summary_scope: '1' })).total, gatewayAlice.connections);
    assert.equal(ok(await logs('admin', pairOf(gatewayAlice))).total, gatewayAlice.connections + 1);
});

test('a restricted user sees only their own traffic; activity.all and admins see everything', { skip }, async () => {
    const everyFlow = flowsOf(seeded).size;
    const aliceFlows = flowsOf(seeded.filter((e) => e.user_id === ALICE)).size;
    const alice = ok(await logs('alice'));
    assert.equal(alice.total, aliceFlows);
    assert.ok(alice.events.every((e) => e.user_id === ALICE));
    for (const sub of ['watcher', 'admin']) assert.equal(ok(await logs(sub)).total, everyFlow, sub);
    const aliceSummary = ok(await summary('alice'));
    assert.ok(aliceSummary.rows.length > 0 && aliceSummary.rows.every((r) => r.userId === ALICE));
    const adminSummary = ok(await summary('admin'));
    assert.equal(ok(await summary('watcher')).total, adminSummary.total);
    assert.ok(adminSummary.total > aliceSummary.total);
    assert.equal(ok(await logs('auditor')).total, 0);
});

test('the user filter list is empty for a restricted user', { skip }, async () => {
    assert.deepEqual(ok(await s.get('alice', '/api/logs/users')), []);
    for (const sub of ['watcher', 'admin']) {
        const ids = ok(await s.get(sub, '/api/logs/users')).map((u) => u.user_id);
        assert.ok(ids.includes(ALICE) && ids.includes(BOB), sub);
    }
});

test("traffic users resolve from the active account's mirror only", { skip }, async () => {
    const inTenant = ok(await logs('support', {}, { tenant: true }));
    assert.deepEqual(inTenant.events.map((e) => e.id).sort(), ['tev-1', 'tev-2']);
    assert.equal(inTenant.users[DANA].display_name, 'Tenant Dana');
    assert.equal(inTenant.users[DANA].email, 'dana@tenant.example');
    assert.deepEqual(inTenant.users[EVE], { user_id: EVE, display_name: '', email: '' });
    const tenantSummary = ok(await summary('support', {}, { tenant: true }));
    assert.equal(tenantSummary.users[DANA].display_name, 'Tenant Dana');
    assert.deepEqual(tenantSummary.users[EVE], { user_id: EVE, display_name: '', email: '' });
    assert.doesNotMatch(JSON.stringify([inTenant, tenantSummary]), /Main (Dana|Eve)|@main\.example/);
    const main = ok(await logs('admin'));
    assert.equal(main.users[DANA].display_name, 'Main Dana');
});

test('Tenant Support sees all of the tenant traffic in tenant mode and only its own outside it', { skip }, async () => {
    assert.equal(ok(await logs('support', {}, { tenant: true })).total, 2);
    assert.equal(ok(await summary('support', {}, { tenant: true })).total, 2);
    assert.equal(ok(await logs('support')).total, 0);
    assert.deepEqual(ok(await s.get('support', '/api/logs/users')), []);
});

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { seamSkipReason } = require('./helpers/pg-test');
const { activityServer, TENANT } = require('./helpers/activity-server');

const skip = seamSkipReason();
const s = activityServer();

const IVAN = 'oauth2|azure|ivan';
const JUDY = 'oauth2|azure|judy';
const KIM = 'oauth2|azure|kim';
const MIA = 'oauth2|azure|mia';
const NORA = 'oauth2|azure|nora';
let bodyPath = '';

before(async () => {
    if (skip) return;
    await s.start();
    await s.sql(`INSERT INTO users (tenant, user_id, display_name, email) VALUES
        ('', $1, 'Main Ivan', 'ivan@main.example'), ('', $2, 'Main Judy', 'judy@main.example'), ('', $3, 'Main Kim', 'kim@main.example'),
        ('', $4, 'Main Mia', 'mia@main.example'), ($5, $4, 'Tenant Mia', 'mia@tenant.example')`, [IVAN, JUDY, KIM, MIA, TENANT]);
    await s.sql(`INSERT INTO admin_events (id, tenant, timestamp, message, initiator_id, target_id, meta, raw_json) VALUES
        ('t-1', $1, '2026-11-20T10:00:01Z', 'user role updated', $2, $3, $4, '{}'),
        ('t-2', $1, '2026-11-20T10:00:02Z', 'group added to user', $5, $3, $6, $7),
        ('t-3', $1, '2026-11-20T10:00:03Z', 'user role updated', $8, $8, $9, '{}'),
        ('m-1', '', '2026-11-20T10:00:04Z', 'user role updated', $8, $8, $9, '{}'),
        ('t-4', $1, '2026-11-20T10:00:05Z', 'group added', $10, '', '{}', $11),
        ('t-5', $1, '2026-11-20T10:00:06Z', 'group added', $10, '', '{}', $12)`,
        [TENANT, IVAN, JUDY, JSON.stringify({ user_id: JUDY }), KIM, JSON.stringify({ user_name: '', group: 'ops' }),
            JSON.stringify({ initiator_name: 'Stored Kim', initiator_email: 'kim@stored.example' }), MIA, JSON.stringify({ user_id: MIA }),
            NORA, JSON.stringify({ initiator_name: 'Nora Before', initiator_email: 'nora@old.example' }),
            JSON.stringify({ initiator_name: 'Nora After', initiator_email: 'nora@new.example' })]);
    await s.sql(`INSERT INTO app_audit (tenant, actor_name, action, target) VALUES ('', 'admin', 'group.create', 'main-group'), ($1, 'admin', 'group.create', 'tenant-group')`, [TENANT]);
    await s.sql(`INSERT INTO ip_assignments (tenant, ip, peer_id, peer_name, first_seen, last_seen, released_at) VALUES
        ('', '100.64.0.1', 'p-released', 'released', '2026-11-01T00:00:00Z', '2026-11-20T00:00:00Z', '2026-11-28T00:00:00Z'),
        ('', '100.64.0.2', 'p-active', 'active', '2026-11-01T00:00:00Z', '2026-11-25T00:00:00Z', NULL),
        ($1, '100.70.0.1', 'p-tenant', 'tenant', '2026-11-01T00:00:00Z', '2026-11-25T00:00:00Z', NULL)`, [TENANT]);
    const sent = await s.sql(`INSERT INTO outbound_log (channel, recipient, subject, body) VALUES ('email', 'ops@example.com', 'Report', '<p>hi</p>') RETURNING id`);
    bodyPath = `/api/outbound-log/${sent.rows[0].id}/body`;
});
after(async () => {
    if (skip) return;
    await s.stop();
});

const ok = (r) => { assert.equal(r.status, 200, r.text); return r.json; };
const TENANT_READS = ['/api/audit', '/api/admin-logs', '/api/ip-history', '/api/ip-history/users'];
const auditReads = () => [...TENANT_READS, '/api/outbound-log', bodyPath];

test('the Audit Logs reads need audit.view', { skip }, async () => {
    for (const path of auditReads()) {
        for (const sub of ['alice', 'watcher', 'support']) assert.equal((await s.get(sub, path)).status, 403, `${sub} ${path}`);
        for (const sub of ['auditor', 'admin']) assert.equal((await s.get(sub, path)).status, 200, `${sub} ${path}`);
    }
    assert.equal(ok(await s.get('auditor', bodyPath)).body, '<p>hi</p>');
});

test('Tenant Support reads the tenant Audit Logs in tenant mode, but never Notifications', { skip }, async () => {
    for (const path of TENANT_READS) assert.equal((await s.get('support', path, { tenant: true })).status, 200, path);
    for (const sub of ['support', 'admin']) {
        for (const path of ['/api/outbound-log', bodyPath]) {
            const r = await s.get(sub, path, { tenant: true });
            assert.equal(r.status, 403, `${sub} ${path}`);
            assert.equal(r.json.error, 'Not available while managing a tenant');
        }
    }
    for (const path of TENANT_READS) assert.equal((await s.get('alice', path, { tenant: true })).status, 403, path);
    assert.deepEqual(ok(await s.get('support', '/api/audit', { tenant: true })).events.map((r) => r.target), ['tenant-group']);
    assert.deepEqual(ok(await s.get('support', '/api/ip-history', { tenant: true })).rows.map((r) => r.peerId), ['p-tenant']);
    assert.deepEqual(ok(await s.get('admin', '/api/audit')).events.map((r) => r.target), ['main-group']);
});

test('a tenant NetBird event never shows a main-account name or e-mail', { skip }, async () => {
    const res = ok(await s.get('support', '/api/admin-logs', { tenant: true }));
    assert.deepEqual(res.events.map((e) => e.id).sort(), ['t-1', 't-2', 't-3', 't-4', 't-5']);
    assert.deepEqual(res.users[IVAN], { user_id: IVAN, display_name: '', email: '' });
    const byId = Object.fromEntries(res.events.map((e) => [e.id, e]));
    assert.deepEqual(byId['t-1'].meta, { user_id: JUDY });
    assert.doesNotMatch(JSON.stringify(res), /Main (Ivan|Judy|Kim)|@main\.example/);
});

test('the initiator name stored on an event names the initiator only', { skip }, async () => {
    const res = ok(await s.get('support', '/api/admin-logs', { tenant: true }));
    assert.deepEqual(res.users[KIM], { user_id: KIM, display_name: '', email: '' });
    const event = res.events.find((e) => e.id === 't-2');
    assert.equal(event.initiator_name, 'Stored Kim');
    assert.equal(event.initiator_email, 'kim@stored.example');
    const affected = event.meta;
    assert.equal(affected.user_name, 'judy');
    assert.doesNotMatch(JSON.stringify(res.events.map((e) => e.meta)), /Stored Kim|kim@stored\.example/);
});

test('each event of an initiator outside the mirror keeps its own stored name', { skip }, async () => {
    const res = ok(await s.get('support', '/api/admin-logs', { tenant: true }));
    const byId = Object.fromEntries(res.events.map((e) => [e.id, e]));
    assert.deepEqual(res.users[NORA], { user_id: NORA, display_name: '', email: '' });
    assert.deepEqual([byId['t-4'].initiator_name, byId['t-4'].initiator_email], ['Nora Before', 'nora@old.example']);
    assert.deepEqual([byId['t-5'].initiator_name, byId['t-5'].initiator_email], ['Nora After', 'nora@new.example']);
    assert.equal(byId['t-3'].initiator_name, undefined);
});

test('the same user id in two accounts resolves to the active account', { skip }, async () => {
    const tenant = ok(await s.get('support', '/api/admin-logs', { tenant: true }));
    assert.equal(tenant.users[MIA].display_name, 'Tenant Mia');
    assert.equal(tenant.events.find((e) => e.id === 't-3').meta.user_name, 'Tenant Mia');
    const main = ok(await s.get('admin', '/api/admin-logs'));
    assert.deepEqual(main.events.map((e) => e.id), ['m-1']);
    assert.equal(main.users[MIA].display_name, 'Main Mia');
    assert.equal(main.events[0].meta.user_name, 'Main Mia');
});

test('IP History sorts Last Seen by the release time when an address was released', { skip }, async () => {
    const order = async (dir) => ok(await s.get('auditor', `/api/ip-history?sort=lastSeen&dir=${dir}`)).rows.map((r) => r.peerId);
    assert.deepEqual(await order('desc'), ['p-released', 'p-active']);
    assert.deepEqual(await order('asc'), ['p-active', 'p-released']);
});

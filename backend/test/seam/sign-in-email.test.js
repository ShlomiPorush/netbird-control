const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { seamSkipReason, createDatabase, cleanups } = require('../helpers/pg-test');
const { startFakeNetbird } = require('../helpers/fake-netbird');
const { startInstance } = require('../helpers/instances');

const APP = path.join(__dirname, 'scenarios', 'app.js');

async function setup(t) {
    const database = await createDatabase();
    const cleanup = cleanups(t);
    const nb = await startFakeNetbird();
    cleanup(async () => { await nb.close(); await database.drop(); });
    nb.state.users.push({ id: 'u1', name: 'Dana', email: 'dana@example.com', role: 'user', auto_groups: [] });
    nb.state.peers.push(
        { id: 'p1', name: 'laptop', os: 'Windows 11', user_id: 'u1', last_login: '2026-12-01T07:00:00Z', country_code: 'IL', city_name: 'Tel Aviv', connection_ip: '198.51.100.7', groups: [] },
        { id: 'p2', name: 'server', os: 'Linux', user_id: '', last_login: '2026-07-01T07:00:00Z', groups: [] },
    );
    const app = await startInstance({ ...database.env, ...nb.envFor('a') }, APP, { name: 'A' });
    cleanup(() => app.stop());
    await app.call('init');
    await app.call('db', { fn: 'setSmtpConfig', args: [{ enabled: true, host: 'smtp.example.invalid' }] });
    await app.call('refreshUsers');
    const queued = async () => {
        const rows = await app.call('sql', { text: `SELECT channel, payload FROM outbox ORDER BY id` });
        await app.call('sql', { text: `DELETE FROM outbox` });
        return rows;
    };
    return { nb, app, queued };
}

test('a sign-in after the first sync queues one email for the device owner', { skip: seamSkipReason() }, async (t) => {
    const { nb, app, queued } = await setup(t);
    await app.call('db', { fn: 'setSetting', args: ['sign_in_email', 'true'] });
    await app.call('refreshPeers');
    assert.deepEqual(await queued(), []);

    nb.state.peers[0].last_login = '2026-12-02T07:00:00Z';
    nb.state.peers[1].last_login = '2026-12-02T07:05:00Z';
    await app.call('refreshPeers');
    assert.deepEqual(await queued(), [{ channel: 'sign-in-email', payload: {
        userId: 'u1', to: 'dana@example.com', name: 'Dana', device: 'laptop', os: 'Windows 11',
        location: 'Tel Aviv, Israel', ip: '198.51.100.7', at: '2026-12-02T07:00:00Z',
    } }]);

    await app.call('refreshPeers');
    assert.deepEqual(await queued(), []);
});

test('a new device enrolling counts as a sign-in', { skip: seamSkipReason() }, async (t) => {
    const { nb, app, queued } = await setup(t);
    await app.call('db', { fn: 'setSetting', args: ['sign_in_email', 'true'] });
    await app.call('refreshPeers');
    nb.state.peers.push({ id: 'p3', name: 'phone', os: 'Android 15', user_id: 'u1', last_login: '2026-12-02T08:00:00Z', groups: [] });
    await app.call('refreshPeers');
    const rows = await queued();
    assert.deepEqual(rows.map((r) => [r.channel, r.payload.device]), [['sign-in-email', 'phone']]);
});

test('the first device of a user the app has not cached yet is queued for that user', { skip: seamSkipReason() }, async (t) => {
    const { nb, app, queued } = await setup(t);
    await app.call('db', { fn: 'setSetting', args: ['sign_in_email', 'true'] });
    await app.call('refreshPeers');
    nb.state.users.push({ id: 'u2', name: 'Noa', email: 'noa@example.com', role: 'user', auto_groups: [] });
    nb.state.peers.push({ id: 'p4', name: 'noa-laptop', os: 'macOS', user_id: 'u2', last_login: '2026-12-02T09:00:00Z', groups: [] });
    await app.call('refreshPeers');
    const rows = await queued();
    assert.deepEqual(rows.map((r) => [r.channel, r.payload.userId, r.payload.to, r.payload.device]), [['sign-in-email', 'u2', '', 'noa-laptop']]);
});

test('no sign-in email until an admin turns it on', { skip: seamSkipReason() }, async (t) => {
    const { nb, app, queued } = await setup(t);
    await app.call('refreshPeers');
    nb.state.peers[0].last_login = '2026-12-02T07:00:00Z';
    await app.call('refreshPeers');
    assert.deepEqual(await queued(), []);
});

test('a device blocked by compliance gets the compliance email instead of the sign-in email', { skip: seamSkipReason() }, async (t) => {
    const { nb, app, queued } = await setup(t);
    await app.call('db', { fn: 'setSetting', args: ['sign_in_email', 'true'] });
    nb.state.peers[0].approval_required = true;
    await app.call('refreshPeers');
    nb.state.peers[0].last_login = '2026-12-02T07:00:00Z';
    await app.call('refreshPeers');
    assert.deepEqual((await queued()).map((r) => r.channel), ['compliance-email']);
});

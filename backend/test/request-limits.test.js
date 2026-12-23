const test = require('node:test');
const assert = require('node:assert/strict');

const nb = require('../lib/netbird');
const host = (id, groups = []) => ({ id, name: id, address: '10.0.0.5', type: 'host', groups });
const inventory = () => ({
    networks: [{ id: 'net-1', name: 'Office', resources: ['web', 'db'] }, { id: 'net-2', name: 'Lab', resources: ['range'] }],
    resources: [host('web', [{ id: 'g-web' }]), host('db'), { ...host('range'), type: 'subnet', address: '10.0.0.0/24' }],
});
let live = inventory(), reads = 0;
const cached = { ...inventory(), policies: [{ id: 'p', name: 'Web', enabled: true, rules: [{ enabled: true, protocol: 'tcp', ports: ['443'], destinationResource: { id: 'web' } }] }], routes: [], nameservers: [], zones: [], setupKeys: [] };
nb.getUsageData = async () => cached;
nb.getGroupRefMap = async () => ({});
nb.netbirdGet = async (path) => {
    if (path !== '/api/networks' && path !== '/api/networks/resources') return [];
    reads++;
    if (!live) throw new Error('NetBird is down');
    return path === '/api/networks' ? live.networks : live.resources;
};

const core = require('../lib/core');
const settings = new Map();
let inserted = [];
core.pool.query = async (sql, params = []) => {
    if (/FROM access_profiles/.test(sql)) return { rows: [{ id: 5, name: 'Web Profile', group_id: 'g-web', shared: true, protocol: 'tcp', ports: '443', sources: [] }, { id: 6, name: 'Lab Profile', group_id: 'g-lab', shared: true, protocol: 'tcp', ports: '22', sources: [] }] };
    if (/INSERT INTO access_requests/.test(sql)) {
        inserted.push(params);
        return { rows: [{ id: inserted.length, targets: JSON.parse(params[3]), kind: params[6], status: 'pending' }] };
    }
    if (/SELECT value FROM app_settings/.test(sql)) return { rows: settings.has(params[0]) ? [{ value: settings.get(params[0]) }] : [] };
    if (/INTO app_settings/.test(sql) && params.length > 1) settings.set(params[0], params[1]);
    return { rows: [] };
};
core.pool.connect = async () => ({ query: core.pool.query, release() { } });
const { createAccessRequest, searchRequestTargets, requestTargetLimit, getRequestLimits, setRequestLimits, setAutoApprovalConfig } = require('../db');

const alice = { user_id: 'u-alice', name: 'Alice', email: 'alice@example.com', groups: ['staff'], isAdmin: true };
const T = { net1: { type: 'network', id: 'net-1' }, net2: { type: 'network', id: 'net-2' }, web: { type: 'resource', id: 'web' }, db: { type: 'resource', id: 'db' }, range: { type: 'resource', id: 'range' }, webProfile: { type: 'profile', id: '5' }, labProfile: { type: 'profile', id: '6' } };
const webPort = { ...T.web, access: { tcp: ['443'] } };
const submit = (...targets) => createAccessRequest({ targets, reason: 'work', requestedMinutes: 60 }, alice);
const refused = (name) => (e) => e.code === 'REQUEST_LIMITED' && e.message.startsWith(`"${name}" can't be requested`);
const names = async (q, options) => (await searchRequestTargets(q, options)).results.map((r) => r.id + (r.access ? ':port' : ''));
test.beforeEach(() => { settings.clear(); inserted = []; live = inventory(); reads = 0; });

test('everything can be requested until an admin changes the limits, without an extra NetBird read', async () => {
    assert.deepEqual(await getRequestLimits(), { networks: true, ranges: true, profiles: true, blocked: [] });
    await submit(T.net1, T.range, T.webProfile);
    assert.equal(inserted.length, 1);
    assert.equal(reads, 0);
});

for (const [key, target, name] of [['networks', T.net1, 'Office'], ['ranges', T.range, 'range'], ['profiles', T.webProfile, 'Web Profile']]) {
    test(`turning ${key} off refuses the whole request and names the target; a single resource still passes`, async () => {
        await setRequestLimits({ [key]: false });
        await assert.rejects(submit(T.web, target), refused(name));
        assert.equal(inserted.length, 0);
        await submit(T.web);
        assert.equal(inserted.length, 1);
    });
}

test('a blocked network covers its resources, their ports and the profiles that contain them', async () => {
    await setRequestLimits({ block: [{ ...T.net1, name: 'Office' }] });
    await assert.rejects(submit(T.net1), refused('Office'));
    await assert.rejects(submit(T.db), refused('db'));
    await assert.rejects(submit(webPort), refused('Web'));
    await assert.rejects(submit(T.webProfile), refused('Web Profile'));
    await submit(T.net2, T.range, T.labProfile);
    assert.equal(inserted.length, 1);
});

test('a blocked resource covers its network and the profiles that contain it, not its neighbours', async () => {
    await setRequestLimits({ block: [{ ...T.web, name: 'web' }] });
    await assert.rejects(submit(T.web), refused('web'));
    await assert.rejects(submit(T.net1), refused('Office'));
    await assert.rejects(submit(T.webProfile), refused('Web Profile'));
    await submit(T.db);
    assert.equal(inserted.length, 1);
});

test('a limit decides by what NetBird says now, not by the cached copy', async () => {
    await setRequestLimits({ block: [{ ...T.net2, name: 'Lab' }] });
    live.networks = [{ id: 'net-1', name: 'Office', resources: ['db'] }, { id: 'net-2', name: 'Lab', resources: ['range', 'web'] }];
    await assert.rejects(submit(T.web), refused('web'));
});

test('when NetBird cannot be read, a request that may be limited is refused and nothing is stored', async () => {
    await setRequestLimits({ block: [{ ...T.net1, name: 'Office' }] });
    live = null;
    await assert.rejects(submit(T.range), (e) => e.code === 'REQUEST_LIMITED' && /Try again/.test(e.message));
    await setRequestLimits({ unblock: [T.net1], block: [{ ...T.db, name: 'db' }], ranges: false });
    await assert.rejects(submit(T.web), /Try again/);
    await assert.rejects(submit(T.db), refused('db'));
    assert.equal(inserted.length, 0);
});

test('a self-service rule does not get around a limit', async () => {
    await setAutoApprovalConfig({ trusted: [], rules: [{ targets: [{ ...T.web, name: 'web' }], groupIds: ['staff'], maxMinutes: 0, enabled: true }] });
    await setRequestLimits({ block: [{ ...T.web, name: 'web' }] });
    await assert.rejects(submit(T.web), refused('web'));
});

test('a device bypass request is not limited', async () => {
    await setRequestLimits({ networks: false, ranges: false, profiles: false, block: [{ ...T.net1, name: 'Office' }] });
    live = null;
    await assert.rejects(createAccessRequest({ kind: 'bypass', targets: [{ type: 'peer', id: 'p1', name: 'Laptop' }], reason: 'work' }, alice), /does not belong to you/);
    assert.equal(reads, 0);
});

test('only the request search leaves limited targets out', async () => {
    assert.deepEqual(await names('web', { forRequest: true }), ['web', 'web:port', '5']);
    await setRequestLimits({ block: [{ ...T.web, name: 'web' }], networks: false });
    assert.deepEqual(await names('web', { forRequest: true }), []);
    assert.deepEqual(await names('lab', { forRequest: true }), ['6']);
    assert.deepEqual(await names('web'), ['web', 'web:port', '5']);
    assert.deepEqual(await names('lab'), ['net-2', '6']);
});

test('the link check gives the same answer as the submission', async () => {
    assert.deepEqual(await requestTargetLimit(T.net1), { message: '' });
    await setRequestLimits({ networks: false });
    assert.match((await requestTargetLimit(T.net1)).message, /^"Office" can't be requested/);
});

test('each save changes only what it names', async () => {
    await setRequestLimits({ networks: false, block: [{ ...T.web, name: 'web' }] });
    await setRequestLimits({ block: [{ ...T.db, name: 'db' }] });
    const limits = await setRequestLimits({ profiles: false, unblock: [T.web] });
    assert.deepEqual(limits, { networks: false, ranges: true, profiles: false, blocked: [{ ...T.db, name: 'db' }] });
    assert.deepEqual(await getRequestLimits(), limits);
});

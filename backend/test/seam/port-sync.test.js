const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const path = require('path');
const { seamSkipReason, createDatabase, cleanups } = require('../helpers/pg-test');
const { startFakeNetbird } = require('../helpers/fake-netbird');
const { startInstance } = require('../helpers/instances');

const APP = path.join(__dirname, 'scenarios', 'app.js');
const IP = '203.0.113.10';
const rec = (port, over = {}) => ({ id: `vm-${port}`, name: `Server ${port}`, site: 'North', address: IP, port, ...over });

async function startSource() {
    const source = { data: [], status: 200 };
    const srv = http.createServer((req, res) => {
        res.writeHead(source.status, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ status: 'OK', data: source.data, rejected: source.rejected || [] }));
    });
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    source.url = `http://127.0.0.1:${srv.address().port}/ports`;
    source.close = () => new Promise((r) => { srv.closeAllConnections(); srv.close(r); });
    return source;
}

async function setup(t) {
    const database = await createDatabase();
    const cleanup = cleanups(t);
    const nb = await startFakeNetbird(['a']);
    const source = await startSource();
    cleanup(async () => { await source.close(); await nb.close(); await database.drop(); });
    const farm = { id: 'n-farm', name: 'Farm' };
    Object.defineProperty(farm, 'resources', { enumerable: true, get: () => nb.state.resources.filter((r) => r.network_id === 'n-farm').map((r) => r.id) });
    nb.state.networks.push(farm);
    nb.state.groups.push({ id: 'g-tech', name: 'Tech' }, { id: 'g-prof', name: 'Tech Access' });
    nb.state.resources.push({ id: 'r-shared', name: 'Farm IP', address: IP, type: 'host', enabled: true, groups: [], network_id: 'n-farm' });
    nb.state.policies.push(
        { id: 'pol-prof', name: 'Tech Access', enabled: true, source_posture_checks: ['pc-1'], rules: [{ enabled: true, action: 'accept', protocol: 'all', sources: [{ id: 'g-tech' }], destinations: [{ id: 'g-prof' }] }] },
        { id: 'pol-manual', name: 'Company Host', enabled: true, rules: [{ enabled: true, action: 'accept', protocol: 'tcp', ports: ['22'], sources: [{ id: 'g-admins' }], destinationResource: { id: 'r-shared' } }] },
    );
    nb.state.fixed['GET /api/reverse-proxies/services'] = { status: 200, body: [] };
    const app = await startInstance({ ...database.env, ...nb.envFor('a') }, APP, { name: 'A' });
    cleanup(() => app.stop());
    await app.call('init');
    const [{ id: profileId }] = await app.call('sql', { text: `INSERT INTO access_profiles (name, group_id, policy_id, sources, protocol, ports, shared, tenant) VALUES ('Tech', 'g-prof', 'pol-prof', '["g-tech"]', 'all', '', TRUE, '') RETURNING id` });
    const db = (fn, ...args) => app.call('db', { fn, args });
    const cfg = { kind: 'ports', name: 'Farm Ports', endpointUrl: source.url, profileIds: [profileId], siteNetworks: { North: 'n-farm' }, intervalMinutes: 15 };
    const { id } = await db('createAutomation', cfg);
    const approve = async () => db('approveAutomation', id, { planId: (await db('dryRunAutomation', id)).planId });
    const sync = () => db('runAutomation', id, { trigger: 'manual' });
    const policyOf = (address) => nb.state.policies.find((p) => p.name === `Managed Ports - ${address}`);
    const portsOf = (address) => (policyOf(address) ? policyOf(address).rules[0].ports : null);
    const writes = () => nb.log.filter((e) => e.method !== 'GET').length;
    return { nb, source, app, db, id, cfg, approve, sync, policyOf, portsOf, writes };
}
const seam = { skip: seamSkipReason() };

test('nothing is written before the reviewed list is approved, and a stale approval is refused', seam, async (t) => {
    const { source, db, id, cfg, sync, portsOf, writes } = await setup(t);
    source.data = [rec(80)];
    const before = writes();
    await assert.rejects(sync(), /Review and approve/);
    await db('updateAutomation', id, { ...cfg, enabled: true });
    await assert.rejects(sync(), /Review and approve/);
    const { planId } = await db('dryRunAutomation', id);
    source.data = [rec(80), rec(81)];
    await assert.rejects(db('approveAutomation', id, { planId }), /list changed/);
    assert.equal(writes(), before);
    await db('approveAutomation', id, { planId: (await db('dryRunAutomation', id)).planId });
    assert.deepEqual(portsOf(IP), ['80', '81']);
    assert.equal((await sync()).status, 'ok');
});

test('the policy carries the profile people, device checks and state, and manual policies stay as they were', seam, async (t) => {
    const { nb, source, approve, sync, policyOf } = await setup(t);
    const manual = structuredClone(nb.state.policies.find((p) => p.id === 'pol-manual'));
    source.data = [rec(80)];
    await approve();
    assert.deepEqual(policyOf(IP).source_posture_checks, ['pc-1']);
    assert.deepEqual(policyOf(IP).rules[0].sources, ['g-tech']);
    nb.state.policies.find((p) => p.id === 'pol-prof').enabled = false;
    await sync();
    assert.equal(policyOf(IP).enabled, false);
    nb.state.policies.splice(nb.state.policies.findIndex((p) => p.id === 'pol-prof'), 1);
    const run = await sync();
    assert.equal(run.status, 'error');
    assert.deepEqual(nb.state.policies.find((p) => p.id === 'pol-manual'), manual);
});

test('approving reports success when some addresses are already open', seam, async (t) => {
    const { nb, source, approve, portsOf } = await setup(t);
    nb.state.resources.push({ id: 'r-open', name: 'Open', address: '203.0.113.40', type: 'host', enabled: true, groups: [], network_id: 'n-farm' });
    nb.state.policies.push({ id: 'pol-open', name: 'Open', enabled: true, rules: [{ enabled: true, action: 'accept', protocol: 'all', sources: [{ id: 'g-tech' }], destinationResource: { id: 'r-open' } }] });
    source.data = [rec(80), rec(8443, { address: '203.0.113.40' })];
    const out = await approve();
    assert.deepEqual([out.status, out.created, out.skipped], ['ok', 1, 1]);
    assert.deepEqual(portsOf(IP), ['80']);
});

test('a failed or empty source changes nothing', seam, async (t) => {
    const { source, approve, sync, portsOf, writes } = await setup(t);
    source.data = [rec(80)];
    await approve();
    const before = writes();
    source.status = 500;
    assert.equal((await sync()).status, 'error');
    Object.assign(source, { status: 200, data: [] });
    assert.equal((await sync()).status, 'error');
    assert.equal(writes(), before);
    assert.deepEqual(portsOf(IP), ['80']);
});

test('a large close stops the sync until it is approved', seam, async (t) => {
    const { source, approve, sync, portsOf } = await setup(t);
    source.data = [rec(80), rec(81), rec(82)];
    await approve();
    source.data = [rec(80)];
    const run = await sync();
    assert.equal(run.status, 'warning');
    assert.match(run.error, /close 2 of 3/);
    assert.deepEqual(portsOf(IP), ['80', '81', '82']);
    await approve();
    assert.deepEqual(portsOf(IP), ['80']);
});

test('a new address is created in the network of its site and removed with its last port', seam, async (t) => {
    const { nb, source, approve, app } = await setup(t);
    source.data = [rec(80), rec('all', { id: 'vm-new', name: 'Mail', address: '203.0.113.50' })];
    await approve();
    const made = nb.state.resources.find((r) => r.address === '203.0.113.50');
    assert.deepEqual([made.network_id, made.name, made.groups], ['n-farm', 'Mail', []]);
    source.data = [rec(80)];
    await approve();
    assert.equal(nb.state.resources.some((r) => r.id === made.id), false);
    assert.deepEqual(await app.call('sql', { text: 'SELECT * FROM port_resources' }), []);
});

test('a created resource that got another policy by hand is kept with that policy', seam, async (t) => {
    const { nb, source, approve } = await setup(t);
    source.data = [rec(80), rec(81, { address: '203.0.113.50' })];
    await approve();
    const made = nb.state.resources.find((r) => r.address === '203.0.113.50');
    nb.state.policies.push({ id: 'pol-later', name: 'Later', enabled: true, rules: [{ enabled: true, action: 'accept', protocol: 'tcp', ports: ['25'], sources: ['g-admins'], destinationResource: { id: made.id } }] });
    source.data = [rec(80)];
    await approve();
    assert.ok(nb.state.resources.some((r) => r.id === made.id));
    assert.ok(nb.state.policies.some((p) => p.id === 'pol-later'));
    assert.equal(nb.state.policies.some((p) => p.name === 'Managed Ports - 203.0.113.50'), false);
});

test('a policy whose create answer was lost is taken over, not created twice', seam, async (t) => {
    const { nb, source, db, id, approve, sync } = await setup(t);
    source.data = [rec(80)];
    const held = nb.hold('POST', /^\/api\/policies$/, { when: 'after' });
    const approving = approve();
    await held.reached;
    held.release('drop');
    assert.equal((await approving).status, 'warning');
    assert.equal((await sync()).status, 'ok');
    assert.equal(nb.state.policies.filter((p) => p.name === `Managed Ports - ${IP}`).length, 1);
    await db('deleteAutomation', id);
    assert.equal(nb.state.policies.some((p) => p.name === `Managed Ports - ${IP}`), false);
});

test('deleting the integration closes its ports only, and keeps it when a delete is not confirmed', seam, async (t) => {
    const { nb, source, db, id, approve, policyOf } = await setup(t);
    source.data = [rec(80)];
    await approve();
    nb.state.policies.push({ ...structuredClone(policyOf(IP)), id: 'pol-copy', name: 'Copy' });
    const held = nb.hold('DELETE', /^\/api\/policies\//, { when: 'before' });
    const deleting = db('deleteAutomation', id);
    await held.reached;
    held.release('drop');
    await assert.rejects(deleting, /turned off but not deleted/);
    assert.deepEqual((await db('listAutomations')).map((a) => a.enabled), [false]);
    await db('deleteAutomation', id);
    assert.equal((await db('listAutomations')).length, 0);
    assert.deepEqual(nb.state.policies.map((p) => p.id).sort(), ['pol-copy', 'pol-manual', 'pol-prof']);
});

test('ports move back to the right address after its resource was edited', seam, async (t) => {
    const { nb, source, approve, sync, policyOf } = await setup(t);
    source.data = [rec(80)];
    await approve();
    nb.state.resources.find((r) => r.id === 'r-shared').address = '203.0.113.77';
    await sync();
    const target = nb.state.resources.find((r) => r.id === policyOf(IP).rules[0].destinationResource.id);
    assert.equal(target.address, IP);
});

test('the ledger follows a resource that was replaced in NetBird, so requests stay limited to ports', seam, async (t) => {
    const { nb, source, db, approve, sync, policyOf } = await setup(t);
    source.data = [rec(80), rec(81)];
    await approve();
    source.data = [rec(80)];
    nb.state.resources = nb.state.resources.filter((r) => r.id !== 'r-shared');
    nb.state.networks.push({ id: 'n-new', name: 'New', resources: ['r-moved'] });
    nb.state.resources.push({ id: 'r-moved', name: 'Farm IP', address: IP, type: 'host', enabled: true, groups: [], network_id: 'n-new' });
    policyOf(IP).rules[0].destinationResource.id = 'r-moved';
    assert.match((await sync()).error, /more than the 20% limit/);
    const submit = db('createAccessRequest', { targets: [{ type: 'resource', id: 'r-moved', name: 'x' }], reason: 'work', requestedMinutes: 60 }, { user_id: 'u-alice', name: 'Alice', groups: [] });
    await assert.rejects(submit, /specific port/);
});

test('settings cannot change while an approval is running', seam, async (t) => {
    const { nb, source, db, id, cfg, approve } = await setup(t);
    source.data = [rec(80)];
    const held = nb.hold('POST', /^\/api\/policies$/, { when: 'before' });
    const approving = approve();
    await held.reached;
    await assert.rejects(db('updateAutomation', id, { ...cfg, enabled: false }), /sync is running/);
    held.release();
    assert.equal((await approving).status, 'ok');
    await db('updateAutomation', id, { ...cfg, enabled: false });
    assert.equal((await db('listAutomations'))[0].enabled, false);
});

test('deleting the integration finishes after the answer to a resource delete was lost', seam, async (t) => {
    const { nb, source, db, id, approve } = await setup(t);
    source.data = [rec(80), rec(25, { address: '203.0.113.50' })];
    await approve();
    const held = nb.hold('DELETE', /^\/api\/networks\/.*\/resources\//, { when: 'after' });
    const deleting = db('deleteAutomation', id);
    await held.reached;
    held.release('drop');
    await assert.rejects(deleting, /turned off but not deleted/);
    await db('deleteAutomation', id);
    assert.equal((await db('listAutomations')).length, 0);
});

test('a created resource is kept while a request for it is being approved', seam, async (t) => {
    const { nb, app, source, approve } = await setup(t);
    source.data = [rec(80), rec(25, { address: '203.0.113.50' })];
    await approve();
    const made = nb.state.resources.find((r) => r.address === '203.0.113.50');
    await app.call('sql', {
        text: `INSERT INTO access_requests (requester_id, targets, status) VALUES ('u-alice', $1, 'approving')`,
        params: [JSON.stringify([{ type: 'resource', id: made.id, name: 'x', access: { tcp: ['25'] } }])],
    });
    source.data = [rec(80)];
    await approve();
    assert.ok(nb.state.resources.some((r) => r.id === made.id));
});

test('a change of only the people is reported as an update', seam, async (t) => {
    const { nb, source, approve, sync, policyOf } = await setup(t);
    source.data = [rec(80)];
    await approve();
    nb.state.policies.find((p) => p.id === 'pol-prof').source_posture_checks = ['pc-2'];
    const out = await sync();
    assert.deepEqual([out.created, out.disabled, out.updated], [0, 0, 1]);
    assert.deepEqual(policyOf(IP).source_posture_checks, ['pc-2']);
});

test('a new address that NetBird refuses leaves its network open to requests', seam, async (t) => {
    const { nb, source, db, approve } = await setup(t);
    nb.state.resources = [];
    const refuse = nb.hold('POST', /\/resources$/, { when: 'before' });
    source.data = [rec(80)];
    const approving = approve();
    await refuse.reached;
    refuse.release('drop');
    assert.equal((await approving).failed, 1);
    await db('createAccessRequest', { targets: [{ type: 'network', id: 'n-farm', name: 'Farm' }], reason: 'work', requestedMinutes: 60 }, { user_id: 'u-alice', name: 'Alice', groups: [] });
});

test('a close limit outside 1 to 100 is refused', seam, async (t) => {
    const { db, id, cfg } = await setup(t);
    for (const maxClosePercent of [0, 101, null, 'x']) await assert.rejects(db('updateAutomation', id, { ...cfg, maxClosePercent }), /close limit/);
});

test('one Ports integration per account, and an import brings it back turned off', seam, async (t) => {
    const { source, db, id, cfg, approve } = await setup(t);
    await assert.rejects(db('createAutomation', cfg), /already has a Ports integration/);
    source.data = [rec(80)];
    await approve();
    await db('importAppSettings', await db('exportAppSettings'));
    const [back] = await db('listAutomations');
    assert.deepEqual([back.id, back.kind, back.enabled], [id, 'ports', false]);
});

test('an access request on a shared address needs one open port, at submission and at approval', seam, async (t) => {
    const { source, db, app, approve } = await setup(t);
    const alice = { user_id: 'u-alice', name: 'Alice', email: 'alice@example.com', groups: [] };
    const submit = (target) => db('createAccessRequest', { targets: [target], reason: 'work', requestedMinutes: 60 }, alice);
    const whole = { type: 'resource', id: 'r-shared', name: 'Farm IP' };
    const early = await submit(whole);
    source.data = [rec(80), rec(81)];
    await approve();
    await assert.rejects(db('approveAccessRequest', early.id, { actor: { name: 'Bob' } }), /specific port/);
    await assert.rejects(submit(whole), /specific port/);
    await assert.rejects(submit({ type: 'network', id: 'n-farm', name: 'Farm' }), /specific port/);
    const offered = (await db('searchRequestTargets', 'farm', { forRequest: true })).results;
    assert.deepEqual(offered.map((r) => r.name).sort(), ['Company Host', 'Server 80 - TCP 80', 'Server 81 - TCP 81']);
    assert.ok((await db('searchRequestTargets', 'farm')).results.some((r) => r.type === 'network'));
    const port = await submit({ type: 'resource', id: 'r-shared', name: 'x', access: { tcp: ['81'] } });
    const [stored] = await app.call('sql', { text: `SELECT targets FROM access_requests WHERE id=${Number(port.id)}` });
    assert.equal(stored.targets[0].name, 'Server 81 - TCP 81');
    source.data = [rec(80)];
    await approve();
    await assert.rejects(db('approveAccessRequest', port.id, { actor: { name: 'Bob' } }), /no longer offered/);
});

function moveSharedPolicy(nb, policyOf) {
    nb.state.networks.push({ id: 'n-new', name: 'New', resources: ['r-moved'] });
    nb.state.resources.push({ id: 'r-moved', name: 'Other', address: '203.0.113.99', type: 'host', enabled: true, groups: [], network_id: 'n-new' });
    policyOf(IP).rules[0].destinationResource.id = 'r-moved';
}
const ledgerTarget = async (app) => (await app.call('sql', { text: `SELECT resource_id, network_id FROM port_policies WHERE address='${IP}'` })).map((r) => [r.resource_id, r.network_id]);

test('the ledger follows a moved policy when its address left the source and the sync stopped', seam, async (t) => {
    const { nb, app, source, approve, sync, policyOf } = await setup(t);
    source.data = [rec(80)];
    await approve();
    moveSharedPolicy(nb, policyOf);
    source.data = [rec(80, { address: '203.0.113.60' })];
    assert.match((await sync()).error, /more than the 20% limit/);
    assert.deepEqual(await ledgerTarget(app), [['r-moved', 'n-new']]);
});

test('the ledger stays on the live target when moving a policy back and closing it both fail', seam, async (t) => {
    const { nb, app, source, approve, sync, policyOf } = await setup(t);
    source.data = [rec(80)];
    await approve();
    moveSharedPolicy(nb, policyOf);
    const put = nb.hold('PUT', /^\/api\/policies\//);
    const del = nb.hold('DELETE', /^\/api\/policies\//);
    const syncing = sync();
    await put.reached;
    put.release('drop');
    await del.reached;
    del.release('drop');
    assert.equal((await syncing).status, 'warning');
    assert.deepEqual(await ledgerTarget(app), [['r-moved', 'n-new']]);
    await sync();
    assert.deepEqual(await ledgerTarget(app), [['r-shared', 'n-farm']]);
});

test('every failed delete says that the integration was turned off', seam, async (t) => {
    const { nb, source, db, id, approve } = await setup(t);
    source.data = [rec(80)];
    await approve();
    nb.state.fixed['GET /api/policies'] = { status: 500, body: { message: 'down' } };
    await assert.rejects(db('deleteAutomation', id), /turned off but not deleted/);
    assert.deepEqual((await db('listAutomations')).map((a) => a.enabled), [false]);
});

test('approving a network request is refused when a sync adds a shared address to it meanwhile', seam, async (t) => {
    const { nb, source, db, app, approve } = await setup(t);
    source.data = [rec(80)];
    const request = await db('createAccessRequest', { targets: [{ type: 'network', id: 'n-farm', name: 'Farm' }], reason: 'work', requestedMinutes: 60 }, { user_id: 'u-alice', name: 'Alice', email: 'alice@example.com', groups: [] });
    const reading = nb.hold('GET', /^\/api\/networks\/n-farm\/resources$/);
    const approving = db('approveAccessRequest', request.id, { actor: { name: 'Bob' } });
    await reading.reached;
    await approve();
    reading.release();
    await assert.rejects(approving, /specific port/);
    assert.deepEqual(await app.call('sql', { text: 'SELECT id FROM temporary_access_grants' }), []);
    const [stored] = await app.call('sql', { text: 'SELECT status FROM access_requests' });
    assert.equal(stored.status, 'pending');
});

test('approving a network request is refused when a shared address moved into it since the last sync', seam, async (t) => {
    const { nb, source, db, app, approve } = await setup(t);
    source.data = [rec(80)];
    await approve();
    nb.state.networks.push({ id: 'n-new', name: 'New', resources: ['r-shared'] });
    nb.state.resources.find((r) => r.id === 'r-shared').network_id = 'n-new';
    const request = await db('createAccessRequest', { targets: [{ type: 'network', id: 'n-new', name: 'New' }], reason: 'work', requestedMinutes: 60 }, { user_id: 'u-alice', name: 'Alice', email: 'alice@example.com', groups: [] });
    await assert.rejects(db('approveAccessRequest', request.id, { actor: { name: 'Bob' } }), /specific port/);
    assert.deepEqual(await app.call('sql', { text: 'SELECT id FROM temporary_access_grants' }), []);
});

test('a name changed in the source reaches the request search and a created resource, not one that was there before', seam, async (t) => {
    const { nb, source, db, approve, sync } = await setup(t);
    source.data = [rec(80, { name: 'Web (17)' }), rec(25, { name: 'Mail (18)', address: '203.0.113.50' })];
    await approve();
    const made = nb.state.resources.find((r) => r.address === '203.0.113.50');
    made.description = 'Kept';
    source.data = [rec(80, { name: 'Portal (17)' }), rec(25, { name: 'Post (18)', address: '203.0.113.50' })];
    const out = await sync();
    assert.deepEqual([out.status, out.created, out.disabled, out.updated], ['ok', 0, 0, 1]);
    const renamed = nb.state.resources.find((r) => r.id === made.id);
    assert.deepEqual([renamed.name, renamed.description, renamed.address], ['Post (18)', 'Kept', '203.0.113.50']);
    assert.equal(nb.state.resources.find((r) => r.id === 'r-shared').name, 'Farm IP');
    const search = async (q) => (await db('searchRequestTargets', q, { forRequest: true })).results.map((r) => r.name);
    assert.deepEqual(await search('portal'), ['Portal (17) - TCP 80']);
    assert.deepEqual(await search('(18)'), ['Post (18) - TCP 25']);
    assert.deepEqual(await search('web (17)'), []);
    assert.equal((await sync()).updated, 0);
});

test('a port that could not be closed keeps the name of its server in the search', seam, async (t) => {
    const { nb, source, db, approve } = await setup(t);
    source.data = [rec(80), rec(81)];
    await approve();
    source.data = [rec(80)];
    const put = nb.hold('PUT', /^\/api\/policies\//);
    const approving = approve();
    await put.reached;
    put.release('drop');
    assert.equal((await approving).failed, 1);
    assert.deepEqual((await db('searchRequestTargets', 'server 81', { forRequest: true })).results.map((r) => r.name), ['Server 81 - TCP 81']);
});

test('an address that is open on every port is requested like any other resource until it is shared', seam, async (t) => {
    const { nb, source, db, approve } = await setup(t);
    const alice = { user_id: 'u-alice', name: 'Alice', email: 'alice@example.com', groups: [] };
    const submit = (target) => db('createAccessRequest', { targets: [target], reason: 'work', requestedMinutes: 60 }, alice);
    const search = async (q) => (await db('searchRequestTargets', q, { forRequest: true })).results.map((r) => [r.type, r.name]);
    nb.state.resources.push({ id: 'r-own', name: 'Own Host', address: '203.0.113.60', type: 'host', enabled: true, groups: [], network_id: 'n-farm' });
    const own = (port) => rec(port, { id: '17', name: 'Mail (17)', address: '203.0.113.60' });
    source.data = [own('all'), rec('all', { id: '18', name: 'Files (18)', address: '203.0.113.50' })];
    await approve();
    assert.deepEqual(await search('mail (17)'), [['resource', 'Own Host']]);
    assert.deepEqual(await search('files (18)'), [['resource', 'Files (18)']]);
    assert.deepEqual((await search('farm')).filter(([type]) => type === 'network'), [['network', 'Farm']]);
    const whole = { type: 'resource', id: 'r-own', name: 'Own Host' };
    const request = await submit(whole);
    source.data = [own(25), rec('all', { id: '18', name: 'Files (18)', address: '203.0.113.50' })];
    await approve();
    await assert.rejects(db('approveAccessRequest', request.id, { actor: { name: 'Bob' } }), /specific port/);
    await assert.rejects(submit(whole), /specific port/);
    await assert.rejects(submit({ type: 'network', id: 'n-farm', name: 'Farm' }), /specific port/);
});

test('a resource keeps its name while its ports could not be changed', seam, async (t) => {
    const { nb, source, approve } = await setup(t);
    const at = (port, name) => rec(port, { name, address: '203.0.113.50' });
    source.data = [rec(80), at(25, 'Mail')];
    await approve();
    const nameNow = () => nb.state.resources.find((r) => r.address === '203.0.113.50').name;
    source.data = [rec(80), at(443, 'Web')];
    const put = nb.hold('PUT', /^\/api\/policies\//);
    const approving = approve();
    await put.reached;
    put.release('drop');
    assert.equal((await approving).failed, 1);
    assert.equal(nameNow(), 'Mail');
    await approve();
    assert.equal(nameNow(), 'Web');
});

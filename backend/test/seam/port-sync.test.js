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

const MAPPING = { itemsPath: 'data', nameField: 'name', addressField: 'address', portField: 'port', siteField: 'site' };

async function startSource() {
    const source = { data: [], status: 200 };
    const srv = http.createServer((req, res) => {
        res.writeHead(source.status, { 'content-type': 'application/json' });
        res.end(source.text || JSON.stringify(source.body ? source.body() : { data: source.data }));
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
    await app.call('db', { fn: 'moveLedgerToIntegrations' });
    const [{ id: profileId }] = await app.call('sql', { text: `INSERT INTO access_profiles (name, group_id, policy_id, sources, protocol, ports, shared, tenant) VALUES ('Tech', 'g-prof', 'pol-prof', '["g-tech"]', 'all', '', TRUE, '') RETURNING id` });
    const db = (fn, ...args) => app.call('db', { fn, args });
    const cfg = { kind: 'ports', name: 'Farm Ports', endpointUrl: source.url, profileIds: [profileId], siteNetworks: { North: 'n-farm' }, intervalMinutes: 15, ...MAPPING };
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
    await db('deleteAutomation', id, 'delete');
    assert.equal(nb.state.policies.some((p) => p.name === `Managed Ports - ${IP}`), false);
});

test('deleting the integration closes its ports only, and keeps it when a delete is not confirmed', seam, async (t) => {
    const { nb, source, db, id, approve, policyOf } = await setup(t);
    source.data = [rec(80)];
    await approve();
    nb.state.policies.push({ ...structuredClone(policyOf(IP)), id: 'pol-copy', name: 'Copy' });
    const held = nb.hold('DELETE', /^\/api\/policies\//, { when: 'before' });
    const deleting = db('deleteAutomation', id, 'delete');
    await held.reached;
    held.release('drop');
    await assert.rejects(deleting, /turned off but not deleted/);
    assert.deepEqual((await db('listAutomations')).map((a) => a.enabled), [false]);
    await db('deleteAutomation', id, 'delete');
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
    const deleting = db('deleteAutomation', id, 'delete');
    await held.reached;
    held.release('drop');
    await assert.rejects(deleting, /turned off but not deleted/);
    await db('deleteAutomation', id, 'delete');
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

test('a close limit outside 1 to 100 is refused', seam, async (t) => {
    const { db, id, cfg } = await setup(t);
    for (const maxClosePercent of [0, 101, null, 'x']) await assert.rejects(db('updateAutomation', id, { ...cfg, maxClosePercent }), /removal limit/);
});

test('an import brings a Ports integration back turned off', seam, async (t) => {
    const { source, db, id, approve } = await setup(t);
    source.data = [rec(80)];
    await approve();
    await db('importAppSettings', await db('exportAppSettings'));
    const [back] = await db('listAutomations');
    assert.deepEqual([back.id, back.kind, back.enabled], [id, 'ports', false]);
});

test('a shared address and its network are requested as before, and each port is offered by its server name', seam, async (t) => {
    const { nb, source, db, app, approve } = await setup(t);
    nb.state.users.push({ id: 'u-alice', name: 'Alice', email: 'alice@example.com', role: 'user', auto_groups: [] });
    const alice = { user_id: 'u-alice', name: 'Alice', email: 'alice@example.com', groups: [] };
    const submit = (target) => db('createAccessRequest', { targets: [target], reason: 'work', requestedMinutes: 60 }, alice);
    source.data = [rec(80), rec(81)];
    await approve();
    const whole = { type: 'resource', id: 'r-shared', name: 'Farm IP' };
    const network = { type: 'network', id: 'n-farm', name: 'Farm' };
    for (const target of [whole, network]) {
        const { id } = await submit(target);
        const [stored] = await app.call('sql', { text: `SELECT status, targets FROM access_requests WHERE id=${Number(id)}` });
        assert.deepEqual([stored.status, stored.targets[0].id, stored.targets[0].access], ['pending', target.id, undefined]);
        const earlier = nb.state.policies.map((p) => p.id);
        await db('approveAccessRequest', id, { actor: { name: 'Bob' } });
        const [approved] = await app.call('sql', { text: `SELECT status FROM access_requests WHERE id=${Number(id)}` });
        assert.equal(approved.status, 'approved');
        const granted = nb.state.policies.find((p) => /^Temporary access #/.test(p.name) && !earlier.includes(p.id));
        assert.ok(granted, target.name);
    }
    const offered = (await db('searchRequestTargets', 'farm')).results.map((r) => r.name);
    for (const name of ['Farm IP', 'Farm', 'Server 80 - TCP 80', 'Server 81 - TCP 81']) assert.ok(offered.includes(name), name);
    const port = await submit({ type: 'resource', id: 'r-shared', name: 'x', access: { tcp: ['81'] } });
    const [stored] = await app.call('sql', { text: `SELECT targets FROM access_requests WHERE id=${Number(port.id)}` });
    assert.equal(stored.targets[0].name, 'Server 81 - TCP 81');
    source.data = [rec(80)];
    await approve();
    await assert.rejects(db('approveAccessRequest', port.id, { actor: { name: 'Bob' } }), /no longer offered/);
});

function addHost(nb, id, address) {
    nb.state.networks.push({ id: `n-${id}`, name: `Net ${id}`, resources: [id] });
    nb.state.resources.push({ id, name: `Host ${id}`, address, type: 'host', enabled: true, groups: [], network_id: `n-${id}` });
}
const targetOf = (policy) => policy.rules[0].destinationResource.id;

test('a policy moved by hand to another resource with its address stays there', seam, async (t) => {
    const { nb, source, approve, sync, policyOf } = await setup(t);
    source.data = [rec(80)];
    await approve();
    addHost(nb, 'r-b', IP);
    addHost(nb, 'r-c', IP);
    policyOf(IP).rules[0].destinationResource.id = 'r-b';
    assert.equal((await sync()).status, 'ok');
    assert.equal(targetOf(policyOf(IP)), 'r-b');
    nb.state.resources = nb.state.resources.filter((r) => r.id !== 'r-shared');
    assert.equal((await sync()).status, 'ok');
    assert.equal(targetOf(policyOf(IP)), 'r-b');
});

test('a server is still found by its name after its resource was replaced', seam, async (t) => {
    const { nb, source, db, approve, sync, policyOf } = await setup(t);
    const own = '203.0.113.60';
    addHost(nb, 'r-old', own);
    source.data = [rec('all', { name: 'Mail (17)', address: own })];
    await approve();
    nb.state.resources = nb.state.resources.filter((r) => r.id !== 'r-old');
    addHost(nb, 'r-new', own);
    policyOf(own).rules[0].destinationResource.id = 'r-new';
    await sync();
    assert.deepEqual((await db('searchRequestTargets', 'mail (17)')).results.map((r) => r.id), ['r-new']);
});

test('an approval to close is refused when the policy was moved after the review', seam, async (t) => {
    const { nb, source, db, id, approve, policyOf } = await setup(t);
    source.data = [rec(80), rec(25, { address: '203.0.113.60' })];
    addHost(nb, 'r-own', '203.0.113.60');
    addHost(nb, 'r-other', '203.0.113.99');
    await approve();
    source.data = [rec(25, { address: '203.0.113.60' })];
    const { planId } = await db('dryRunAutomation', id);
    policyOf(IP).rules[0].destinationResource.id = 'r-other';
    await assert.rejects(db('approveAutomation', id, { planId }), /list changed/);
    assert.ok(policyOf(IP));
});

test('every failed delete says that the integration was turned off', seam, async (t) => {
    const { nb, source, db, id, approve } = await setup(t);
    source.data = [rec(80)];
    await approve();
    nb.state.fixed['GET /api/policies'] = { status: 500, body: { message: 'down' } };
    await assert.rejects(db('deleteAutomation', id, 'delete'), /turned off but not deleted/);
    assert.deepEqual((await db('listAutomations')).map((a) => a.enabled), [false]);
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
    const search = async (q) => (await db('searchRequestTargets', q)).results.map((r) => r.name);
    assert.deepEqual(await search('portal'), ['Portal (17) - TCP 80']);
    assert.deepEqual(await search('(18)'), ['Post (18)', 'Post (18) - TCP 25']);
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
    assert.deepEqual((await db('searchRequestTargets', 'server 81')).results.map((r) => r.name), ['Server 81 - TCP 81']);
});

test('an address that is open on every port is found by the name of its server', seam, async (t) => {
    const { nb, source, db, approve } = await setup(t);
    const search = async (q) => (await db('searchRequestTargets', q)).results.map((r) => [r.type, r.name]);
    nb.state.resources.push({ id: 'r-own', name: 'Own Host', address: '203.0.113.60', type: 'host', enabled: true, groups: [], network_id: 'n-farm' });
    source.data = [rec('all', { id: '17', name: 'Mail (17)', address: '203.0.113.60' }), rec('all', { id: '18', name: 'Files (18)', address: '203.0.113.50' })];
    await approve();
    assert.deepEqual(await search('mail (17)'), [['resource', 'Own Host']]);
    assert.deepEqual(await search('files (18)'), [['resource', 'Files (18)']]);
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

const OLD_NOTE = 'Managed by an integration in NetBird Control. Changes made here are overwritten. [ref 0123456789abcdef]';

test('an integration saved by 1.19.0 keeps every port as it is after the update', seam, async (t) => {
    const { nb, source, app, db, id, approve, sync, policyOf, writes } = await setup(t);
    source.data = [rec(80), rec('all', { id: 'vm-new', name: 'Mail', address: '203.0.113.50' })];
    await approve();
    for (const address of [IP, '203.0.113.50']) policyOf(address).description = OLD_NOTE;
    const [saved] = await app.call('sql', { text: 'SELECT * FROM automations' });
    await app.call('sql', { text: 'DELETE FROM automations' });
    await app.call('sql', {
        text: `INSERT INTO automations (id, kind, name, enabled, endpoint_url, auth_type, auth_header, auth_secret, profile_ids, interval_minutes, site_networks, max_close_percent, tenant)
               VALUES ($5,'ports',$1,TRUE,$2,'none','','',$3,15,$4,20,'')`,
        params: [saved.name, saved.endpoint_url, JSON.stringify(saved.profile_ids), JSON.stringify(saved.site_networks), id],
    });
    source.body = () => ({ status: 'OK', data: source.data, rejected: [{ id: 'vm-9', name: 'x', value: 'gone.example.com:5', reason: 'HOSTNAME_NOT_FOUND' }] });
    const before = writes();
    const { entries, removeResources } = await db('dryRunAutomation', id);
    assert.deepEqual([entries.map((e) => e.state), removeResources], [['unchanged', 'unchanged'], []]);
    const out = await sync();
    assert.deepEqual([out.status, out.created, out.disabled, out.updated], ['ok', 0, 0, 0]);
    assert.equal(writes(), before);
    assert.deepEqual((({ itemsPath, portField, siteField }) => [itemsPath, portField, siteField])((await db('listAutomations'))[0]), ['data', 'port', 'site']);
    source.data = [rec(80), rec(81), source.data[1]];
    await sync();
    assert.deepEqual([policyOf(IP).rules[0].ports, policyOf(IP).description], [['80', '81'], OLD_NOTE]);
});

test('any field names, a plain array and a text list work, and nothing is written into descriptions', seam, async (t) => {
    const { nb, source, db, id, cfg, approve, sync, portsOf, policyOf } = await setup(t);
    source.body = () => [{ host: { name: 'Web', ip: IP }, tcp: '80' }, { host: { name: 'New', ip: '203.0.113.50' }, tcp: 'ALL' }];
    const mapped = { ...cfg, itemsPath: '', nameField: 'host.name', addressField: 'host.ip', portField: 'tcp', siteField: '', networkId: 'n-farm' };
    await db('updateAutomation', id, mapped);
    const report = await db('testAutomation', { ...mapped, id });
    assert.deepEqual([report.ok, report.records, report.sites, report.availableFields], [true, 2, [], ['host', 'tcp']]);
    await approve();
    assert.deepEqual(portsOf(IP), ['80']);
    const made = nb.state.resources.find((r) => r.address === '203.0.113.50');
    assert.deepEqual([made.name, made.network_id, made.description, policyOf(IP).description], ['New', 'n-farm', '', '']);

    source.body = () => ({ list: [] });
    const failed = await db('testAutomation', { ...mapped, id });
    assert.deepEqual([failed.kind, failed.ok, failed.stage, failed.availableFields], ['ports', false, 'items', ['list']]);
    assert.equal((await sync()).status, 'error');

    source.body = null;
    source.text = `# farm\n${IP}:80 Web\n203.0.113.50:all, New\n203.0.113.60 No Port`;
    await db('updateAutomation', id, { ...mapped, sourceFormat: 'text' });
    const out = await sync();
    assert.deepEqual([out.created, out.disabled, out.conflicts], [0, 0, 1]);
    assert.match(out.error, /1 record/);
});

test('only the settings that the chosen format uses are stored', seam, async (t) => {
    const { db, id, cfg } = await setup(t);
    const stored = async (over) => { await db('updateAutomation', id, { ...cfg, networkId: 'n-farm', ...over }); return (await db('listAutomations'))[0]; };
    assert.deepEqual((({ networkId, siteNetworks }) => [networkId, siteNetworks])(await stored({})), ['', { North: 'n-farm' }]);
    assert.deepEqual((({ networkId, siteNetworks, siteField }) => [networkId, siteNetworks, siteField])(await stored({ sourceFormat: 'text' })), ['n-farm', {}, '']);
    assert.equal((await stored({ removalMode: 'delete' })).removalMode, 'disable');
    for (const missing of [{ portField: '' }, { addressField: '' }]) await assert.rejects(stored(missing), /address field and the port field/);
});

test('leave open keeps what is open when entries disappear', seam, async (t) => {
    const { nb, source, db, id, cfg, approve, sync, portsOf } = await setup(t);
    await db('updateAutomation', id, { ...cfg, removalMode: 'none' });
    source.data = [rec(80), rec(81), rec('all', { id: 'vm-new', address: '203.0.113.50' })];
    await approve();
    source.data = [rec(82)];
    const out = await sync();
    assert.deepEqual([out.status, out.created, out.disabled], ['ok', 1, 0]);
    assert.deepEqual(portsOf(IP), ['80', '81', '82']);
    assert.ok(nb.state.resources.some((r) => r.address === '203.0.113.50'));
    nb.state.policies.find((p) => p.id === 'pol-prof').source_posture_checks = ['pc-2'];
    await sync();
    assert.deepEqual(nb.state.policies.filter((p) => p.name.startsWith('Managed Ports')).map((p) => p.source_posture_checks), [['pc-2'], ['pc-2']]);
    await db('updateAutomation', id, { ...cfg, removalMode: 'disable' });
    await approve();
    assert.deepEqual([portsOf(IP), portsOf('203.0.113.50')], [['82'], null]);
});

test('an Addresses sync over the removal limit waits for approval of exactly what was reviewed', seam, async (t) => {
    const { nb, app, db, source, cfg } = await setup(t);
    const list = (n) => Array.from({ length: n }, (_, i) => ({ id: `h${i}`, address: `203.0.113.${100 + i}` }));
    source.data = list(4);
    const { id } = await db('createAutomation', { kind: 'addresses', name: 'Hosts', endpointUrl: cfg.endpointUrl, itemsPath: 'data', addressField: 'address', networkId: 'n-farm', removalMode: 'disable', enabled: false });
    const run = () => db('runAutomation', id, { trigger: 'manual' });
    const on = () => nb.state.resources.filter((r) => r.address.startsWith('203.0.113.10') && r.enabled !== false && r.id !== 'r-shared').length;
    assert.equal((await run()).created, 4);
    source.data = list(2);
    const stopped = await run();
    assert.deepEqual([stopped.status, stopped.disabled, on()], ['warning', 0, 4]);
    assert.match(stopped.error, /disable 2 of 4/);
    const reviewed = await db('dryRunAutomation', id);
    assert.deepEqual([reviewed.overLimit, reviewed.removing, reviewed.removable, reviewed.actions[0].action], [true, 2, 4, 'disable']);
    source.data = list(1);
    await assert.rejects(db('approveAutomation', id, { planId: reviewed.planId }), /list changed/);
    source.data = [];
    assert.equal((await run()).status, 'warning');
    const empty = await db('dryRunAutomation', id);
    assert.deepEqual([empty.emptySource, empty.overLimit], [true, false]);
    assert.equal(on(), 4);
    source.data = list(2);
    const done = await db('approveAutomation', id, { planId: reviewed.planId });
    assert.deepEqual([done.status, done.disabled, on()], ['ok', 2, 2]);
    assert.equal((await db('listAutomations')).find((a) => a.id === id).enabled, false);
    assert.equal((await run()).status, 'ok');
    await app.call('sql', { text: `UPDATE automation_resources SET status='active' WHERE address IN ('203.0.113.102','203.0.113.103')` });
    assert.equal((await db('dryRunAutomation', id)).overLimit, false);
    assert.equal((await run()).status, 'ok');
    await app.call('sql', { text: `INSERT INTO automation_pending_creates (tenant, automation_id, external_key, network_id, address, name) VALUES ('', $1, 'lost', 'n-farm', '${IP}', 'Farm IP')`, params: [id] });
    const waiting = await db('dryRunAutomation', id);
    assert.deepEqual([waiting.removing, waiting.removable, waiting.overLimit], [1, 3, true]);
    assert.equal((await run()).status, 'warning');
    await db('forgetAutomation', id);
    assert.deepEqual(await app.call('sql', { text: 'SELECT * FROM automation_pending_creates' }), []);
});

test('an empty list never deletes, even when everything it manages is already disabled', seam, async (t) => {
    const { nb, app, db, source, cfg } = await setup(t);
    source.data = [{ id: 'h1', address: '203.0.113.100' }];
    const hosts = { kind: 'addresses', name: 'Hosts', endpointUrl: cfg.endpointUrl, itemsPath: 'data', addressField: 'address', networkId: 'n-farm', removalMode: 'delete', maxClosePercent: 100 };
    const { id } = await db('createAutomation', hosts);
    await db('runAutomation', id, { trigger: 'manual' });
    await app.call('sql', { text: `UPDATE automation_resources SET status='disabled'` });
    source.data = [];
    assert.equal((await db('runAutomation', id, { trigger: 'manual' })).status, 'warning');
    assert.ok(nb.state.resources.some((r) => r.address.startsWith('203.0.113.100')));
});

async function setupHosts(t, over = {}) {
    const world = await setup(t);
    const { nb, app, db, source, cfg } = world;
    const hosts = { kind: 'addresses', name: 'Hosts', endpointUrl: cfg.endpointUrl, itemsPath: 'data', nameField: 'name', addressField: 'address', networkId: 'n-farm', removalMode: 'disable', maxClosePercent: 100, ...over };
    source.data = [{ id: 'h1', name: 'web', address: '203.0.113.101' }, { id: 'h2', name: 'db', address: '203.0.113.102' }];
    const { id } = await db('createAutomation', hosts);
    const run = () => db('runAutomation', id, { trigger: 'manual' });
    assert.equal((await run()).created, 2);
    const ledger = async (host) => (await app.call('sql', { text: 'SELECT * FROM automation_resources WHERE address = $1', params: [`203.0.113.${host}`] }))[0];
    const resource = async (host) => { const { resource_id } = await ledger(host); return nb.state.resources.find((r) => r.id === resource_id); };
    const approved = async () => (await app.call('sql', { text: 'SELECT updates_approved FROM automations WHERE id = $1', params: [id] }))[0].updates_approved;
    return { ...world, id, run, ledger, resource, approved, approve: async () => db('approveAutomation', id, { planId: (await db('dryRunAutomation', id)).planId }) };
}
const describeResource = ({ id, name, address, description, enabled, groups }) => ({ id, name, address, description, enabled, groups });

test('a new name in the source reaches NetBird and the rest of the resource stays, and a new address replaces the old one', seam, async (t) => {
    const { source, run, resource, writes } = await setupHosts(t);
    const before = await resource(101);
    Object.assign(before, { description: 'written by hand', groups: [{ id: 'g-tech', name: 'Tech' }], enabled: false });
    source.data = [{ ...source.data[0], name: 'web-2' }, source.data[1]];
    const out = await run();
    assert.deepEqual([out.status, out.updated], ['ok', 1]);
    assert.deepEqual(describeResource(await resource(101)), { id: before.id, name: 'web-2', address: '203.0.113.101', description: 'written by hand', enabled: false, groups: ['g-tech'] });
    const settled = writes();
    assert.equal((await run()).updated, 0);
    assert.equal(writes(), settled);
    source.data = [source.data[0], { name: 'db-2', address: '203.0.113.150' }];
    const moved = await run();
    assert.deepEqual([moved.status, moved.created, moved.disabled, (await resource(102)).enabled, (await resource(150)).name], ['ok', 1, 1, false, 'db-2']);
});

test('an integration that 1.19.0 left out of step is corrected after one approval, and asks again after a restore', seam, async (t) => {
    const { app, db, id, run, resource, approve, approved, writes, source } = await setupHosts(t);
    assert.equal(await approved(), true);
    await app.call('sql', { text: `UPDATE automations SET updates_approved = FALSE` });
    await app.call('sql', { text: `UPDATE automation_resources SET address = '203.0.113.150' WHERE address = '203.0.113.101'` });
    source.data = [{ ...source.data[0], address: '203.0.113.150' }, source.data[1], { id: 'h3', name: 'new', address: '203.0.113.103' }];
    const before = writes();
    const stopped = await run();
    assert.deepEqual([stopped.status, stopped.created, writes()], ['warning', 0, before]);
    const review = await db('dryRunAutomation', id);
    assert.deepEqual([review.firstUpdate, review.updating, review.overLimit, review.actions.map((a) => a.action)], [true, 1, false, ['update', 'unchanged', 'create']]);
    assert.deepEqual([review.actions[0].current.address, review.actions[0].address], ['203.0.113.101', '203.0.113.150']);
    const done = await approve();
    assert.deepEqual([done.status, done.updated, done.created, (await resource(150)).address, await approved()], ['ok', 1, 1, '203.0.113.150', true]);
    await db('importAppSettings', await db('exportAppSettings'));
    assert.equal(await approved(), false);
});

test('a resource deleted by hand in NetBird is created again on the next sync', seam, async (t) => {
    const { nb, run, resource, ledger } = await setupHosts(t);
    const old = await resource(101);
    nb.state.resources.splice(nb.state.resources.indexOf(old), 1);
    const out = await run();
    assert.deepEqual([out.status, out.created, out.updated], ['ok', 1, 0]);
    const made = await resource(101);
    assert.deepEqual([made.name, made.address, made.id !== old.id], ['web', '203.0.113.101', true]);
    assert.equal((await ledger(101)).status, 'active');
    assert.equal((await run()).created, 0);
});

test('a resource can be edited while one that is off has its address, and only one of them can be on', seam, async (t) => {
    const { nb, db, resource } = await setupHosts(t);
    const made = await resource(101);
    const old = { id: 'r-old', name: 'old', address: made.address, type: 'host', enabled: false, groups: [], network_id: 'n-farm' };
    nb.state.resources.push(old);
    await db('editResource', 'n-farm', made.id, { ...describeResource(made), description: 'edited' });
    assert.equal((await resource(101)).description, 'edited');
    (await resource(101)).enabled = false;
    await db('editResource', 'n-farm', made.id, describeResource({ ...made, enabled: true }));
    assert.equal((await resource(101)).enabled, false);
    (await resource(101)).enabled = true;
    await assert.rejects(db('editResource', 'n-farm', old.id, { ...describeResource(old), enabled: true }), /already exists in this network/);
    await assert.rejects(db('createClientResource', 'n-farm', { name: 'by hand', address: made.address }), /already exists in this network/);
});

test('a returning record stays off while another resource uses its address', seam, async (t) => {
    const { nb, source, run, resource } = await setupHosts(t);
    const [first, second] = source.data;
    source.data = [second];
    assert.equal((await run()).status, 'ok');
    nb.state.resources.push({ id: 'r-new', name: 'web new', address: first.address, type: 'host', enabled: true, groups: [], network_id: 'n-farm' });
    source.data = [first, second];
    const out = await run();
    assert.deepEqual([out.status, out.failed, (await resource(101)).enabled], ['warning', 1, false]);
    assert.match(out.error, /"web new" now uses/);
});

test('a resource that a Ports integration opens ports on is not moved, renamed or removed by an Addresses integration', seam, async (t) => {
    const world = await setup(t);
    const { db, source, approve, nb, portsOf } = world;
    source.data = [rec(80)];
    await approve();
    source.body = () => ({ data: [rec(80)], hosts: source.hosts });
    source.hosts = [{ id: 'h1', name: 'taken over', address: IP }];
    const hosts = { kind: 'addresses', name: 'Hosts', endpointUrl: source.url, itemsPath: 'hosts', nameField: 'name', addressField: 'address', networkId: 'n-farm', removalMode: 'disable', maxClosePercent: 100 };
    const { id } = await db('createAutomation', hosts);
    const shared = nb.state.resources.find((r) => r.id === 'r-shared');
    const nameBefore = shared.name;
    assert.equal((await db('runAutomation', id, { trigger: 'manual' })).adopted, 1);
    source.hosts = [{ ...source.hosts[0], name: 'renamed' }];
    assert.deepEqual([(await db('dryRunAutomation', id)).summary, (await db('runAutomation', id, { trigger: 'manual' })).updated], [{ unchanged: 1 }, 0]);
    const now = nb.state.resources.find((r) => r.id === 'r-shared');
    assert.deepEqual([now.name, now.address, portsOf(IP)], [nameBefore, IP, ['80']]);
    source.hosts = [{ id: 'h2', name: 'other', address: '203.0.113.160' }];
    for (const removalMode of ['disable', 'delete']) {
        await db('updateAutomation', id, { ...hosts, removalMode });
        assert.equal((await db('dryRunAutomation', id)).actions[0].action, 'keep');
        assert.deepEqual([(await db('runAutomation', id, { trigger: 'manual' })).disabled, portsOf(IP)], [0, ['80']]);
        assert.notEqual(nb.state.resources.find((r) => r.id === 'r-shared').enabled, false);
    }
});

test('a resource whose address is put back leaves the Browser Gateway group that allowed the other address', seam, async (t) => {
    const { nb, db, source, run, resource } = await setupHosts(t);
    nb.state.groups.push({ id: 'g-gwt', name: 'Browser Gateway Targets', resources: [] }, { id: 'g-gw', name: 'Browser Gateway', peers: [] });
    await db('setSetting', 'remote_access_nb', JSON.stringify({ gatewayGroupId: 'g-gw', targetGroupId: 'g-gwt', policyId: 'pol-gw' }));
    await db('setSetting', 'remote_access_config', JSON.stringify({ enabled: true, networks: ['n-farm'] }));
    await db('ensureSettingsCurrent');
    Object.assign(await resource(101), { address: '203.0.113.150', groups: [{ id: 'g-tech' }, { id: 'g-gwt' }] });
    (await resource(102)).groups = [{ id: 'g-tech' }, { id: 'g-gwt' }];
    source.data = [source.data[0], { ...source.data[1], name: 'db-2' }];
    assert.equal((await run()).updated, 2);
    assert.deepEqual([(await resource(101)).groups, (await resource(102)).groups], [['g-tech'], ['g-tech', 'g-gwt']]);
});

async function setupTwo(t) {
    const world = await setup(t);
    const { nb, source, app, db, cfg } = world;
    nb.state.groups.push({ id: 'g-sales', name: 'Sales' }, { id: 'g-prof2', name: 'Sales Access' });
    nb.state.policies.push({ id: 'pol-prof2', name: 'Sales Access', enabled: true, source_posture_checks: [], rules: [{ enabled: true, action: 'accept', protocol: 'all', sources: [{ id: 'g-sales' }], destinations: [{ id: 'g-prof2' }] }] });
    const [{ id: profileId }] = await app.call('sql', { text: `INSERT INTO access_profiles (name, group_id, policy_id, sources, protocol, ports, shared, tenant) VALUES ('Sales', 'g-prof2', 'pol-prof2', '["g-sales"]', 'all', '', TRUE, '') RETURNING id` });
    const second = { id: (await db('createAutomation', { ...cfg, name: 'Sales Ports', itemsPath: 'sales', profileIds: [profileId] })).id };
    source.sales = [];
    source.body = () => ({ data: source.data, sales: source.sales });
    second.approve = async () => db('approveAutomation', second.id, { planId: (await db('dryRunAutomation', second.id)).planId });
    second.sync = () => db('runAutomation', second.id, { trigger: 'manual' });
    const openTo = (group, address = IP) => nb.state.policies.filter((p) => p.name === `Managed Ports - ${address}` && p.rules[0].sources[0] === group)
        .map((p) => (p.rules[0].protocol === 'all' ? 'all' : p.rules[0].ports.join(',')));
    return { ...world, second, openTo };
}

test('two integrations keep their own ports on one resource, and closing one leaves the other', seam, async (t) => {
    for (const [mine, theirs] of [[[80], [81]], [[80], [80]], [[80, 81], [81, 82]], [[80], ['all']]]) {
        await t.test(`${mine} and ${theirs}`, async (sub) => {
            const { nb, source, db, id, approve, sync, second, openTo } = await setupTwo(sub);
            nb.state.policies = nb.state.policies.filter((p) => p.id !== 'pol-manual');
            Object.assign(source, { data: mine.map((p) => rec(p)), sales: theirs.map((p) => rec(p)) });
            assert.equal((await approve()).status, 'ok');
            assert.equal((await second.approve()).status, 'ok');
            const both = [[mine.join(',')], [theirs.join(',')]];
            assert.deepEqual([openTo('g-tech'), openTo('g-sales')], both);
            assert.deepEqual([(await sync()).status, (await second.sync()).status], ['ok', 'ok']);
            assert.deepEqual([openTo('g-tech'), openTo('g-sales')], both);
            assert.equal(nb.state.resources.filter((r) => r.address === IP).length, 1);
            source.data = [rec(443, { address: '203.0.113.50' })];
            await approve();
            assert.deepEqual([openTo('g-tech'), openTo('g-sales')], [[], both[1]]);
            await db('deleteAutomation', id, 'delete');
            assert.deepEqual(openTo('g-sales'), both[1]);
            assert.equal(nb.state.resources.some((r) => r.address === '203.0.113.50'), false);
        });
    }
});

test('a created resource that two integrations use keeps its name and goes with the last of them', seam, async (t) => {
    const { nb, source, approve, second } = await setupTwo(t);
    const at = (name, port) => rec(port, { name, address: '203.0.113.50' });
    const made = () => nb.state.resources.filter((r) => r.address === '203.0.113.50').map((r) => r.name);
    Object.assign(source, { data: [rec(80), at('Web', 443)], sales: [rec(80), at('Shop', 8443)] });
    await approve();
    await second.approve();
    source.data = [rec(80), at('Web 2', 443)];
    await approve();
    assert.deepEqual(made(), ['Web']);
    source.data = [rec(80)];
    await approve();
    assert.deepEqual(made(), ['Web']);
    source.sales = [rec(80)];
    await second.approve();
    assert.deepEqual(made(), []);
});

test('a port that two integrations open is offered once with the names of both', seam, async (t) => {
    const { nb, source, db, approve, second } = await setupTwo(t);
    nb.state.resources.push({ id: 'r-own', name: 'Own Host', address: '203.0.113.60', type: 'host', enabled: true, groups: [], network_id: 'n-farm' });
    const whole = (name) => rec('all', { name, address: '203.0.113.60' });
    Object.assign(source, { data: [rec(80, { name: 'Web' }), rec(81, { name: 'Mail' }), whole('Files')], sales: [rec(80, { name: 'Shop' }), rec(81, { name: 'Mail' }), whole('Archive')] });
    await approve();
    await second.approve();
    const search = async (q) => (await db('searchRequestTargets', q)).results.map((r) => r.name);
    assert.deepEqual(await search('farm ip'), ['Farm IP', 'Company Host', 'Web, Shop - TCP 80', 'Mail - TCP 81']);
    assert.deepEqual([await search('files'), await search('archive')], [['Own Host'], ['Own Host']]);
});

test('ports that an earlier version opened move once to the existing integration', seam, async (t) => {
    const { nb, app, source, db, id, cfg, approve, sync, portsOf, writes } = await setup(t);
    source.data = [rec(80)];
    await approve();
    await app.call('sql', { text: 'INSERT INTO port_policies (tenant, address, resource_id, policy_id, server_names) SELECT tenant, address, resource_id, policy_id, server_names FROM integration_port_policies' });
    await app.call('sql', { text: 'DELETE FROM integration_port_policies' });
    await app.call('sql', { text: `DELETE FROM coordination WHERE key='integration_port_policies'` });
    assert.deepEqual((await db('searchRequestTargets', 'server 80')).results.map((r) => r.name), ['Server 80 - TCP 80']);
    const before = writes();
    for (const early of [['createAutomation', cfg], ['dryRunAutomation', id], ['deleteAutomation', id, 'delete'], ['runAutomation', id, { trigger: 'manual' }]]) await assert.rejects(db(...early), /Try again in a minute/);
    assert.deepEqual([writes(), portsOf(IP)], [before, ['80']]);
    await db('moveLedgerToIntegrations');
    assert.equal((await sync()).status, 'ok');
    assert.equal(writes(), before);
    await db('createAutomation', cfg);
    source.data = [rec(81)];
    await approve();
    await db('moveLedgerToIntegrations');
    assert.deepEqual([(await sync()).status, portsOf(IP), nb.state.policies.filter((p) => p.name.startsWith('Managed Ports')).length], ['ok', ['81'], 1]);
});

async function setupSharedHosts(t, over = {}) {
    const world = await setupTwo(t);
    const { nb, source, app, db } = world;
    const profiles = await app.call('sql', { text: `SELECT id FROM access_profiles WHERE group_id <> '' ORDER BY id` });
    const integration = async (itemsPath, profile, settings = {}) => {
        const { id } = await db('createAutomation', { kind: 'addresses', name: itemsPath, endpointUrl: source.url, itemsPath, nameField: 'name', addressField: 'address', networkId: 'n-farm', removalMode: 'disable', maxClosePercent: 100, profileIds: [profiles[profile].id], ...over, ...settings });
        return { id, run: () => db('runAutomation', id, { trigger: 'manual' }), dryRun: () => db('dryRunAutomation', id) };
    };
    const host = (n) => ({ id: `h${n}`, name: `host ${n}`, address: `203.0.113.${100 + n}` });
    source.lists = { one: [host(1), host(2)], two: [host(1), host(3)] };
    source.body = () => source.lists;
    const shared = () => nb.state.resources.find((r) => r.address === host(1).address);
    const groups = () => shared().groups.map((g) => g.id || g);
    return { ...world, integration, host, shared, groups };
}

test('an address that leaves one Addresses integration stays for the other, without the access of the first', seam, async (t) => {
    for (const removalMode of ['disable', 'delete']) {
        await t.test(removalMode, async (sub) => {
            const { source, integration, host, shared, groups } = await setupSharedHosts(sub, { removalMode });
            const [one, two] = [await integration('one', 0), await integration('two', 1)];
            await one.run();
            await two.run();
            assert.deepEqual(groups(), ['g-prof', 'g-prof2']);
            source.lists.one = [host(2)];
            const plan = await one.dryRun();
            assert.deepEqual([plan.removing, plan.detaching, plan.actions[0].action], [1, 1, 'keep']);
            assert.match(plan.actions[0].note, /stays while another integration also manages this resource, will detach/);
            const out = await one.run();
            assert.deepEqual([out.status, out.disabled, out.updated], ['ok', 0, 1]);
            assert.deepEqual([shared().enabled !== false, groups()], [true, ['g-prof2']]);
            assert.equal((await two.run()).status, 'ok');
            source.lists.two = [host(3)];
            assert.equal((await two.run()).disabled, 1);
            assert.equal(shared() ? shared().enabled : null, removalMode === 'delete' ? null : false);
        });
    }
});

test('a profile that both Addresses integrations use stays on the shared resource', seam, async (t) => {
    const { source, integration, host, groups } = await setupSharedHosts(t);
    const [one, two] = [await integration('one', 0), await integration('two', 0)];
    await one.run();
    await two.run();
    source.lists.one = [host(2)];
    const plan = await one.dryRun();
    assert.deepEqual([plan.detaching, plan.removing], [0, 0]);
    assert.equal((await one.run()).status, 'ok');
    assert.deepEqual(groups(), ['g-prof']);
});

const during = async (held, first, startSecond) => {
    await Promise.race([held.reached, first.then((out) => { throw new Error(`the sync ended before the held request: ${JSON.stringify(out)}`); })]);
    const second = startSecond();
    await new Promise((r) => setTimeout(r, 500));
    held.release();
    return Promise.all([first, second]);
};

test('one address that leaves both Addresses integrations at the same time is removed', seam, async (t) => {
    const { nb, source, integration, host, shared } = await setupSharedHosts(t);
    const [one, two] = [await integration('one', 0), await integration('two', 1)];
    await one.run();
    await two.run();
    source.lists = { one: [host(2)], two: [host(3)] };
    const outs = await during(nb.hold('PUT', /\/resources\//), one.run(), two.run);
    assert.deepEqual(outs.map((o) => [o.status, o.disabled]), [['ok', 0], ['ok', 1]]);
    assert.equal(shared().enabled, false);
});

test('a profile that two integrations drop at the same time does not stay on the resource', seam, async (t) => {
    const { nb, source, integration, host, groups } = await setupSharedHosts(t);
    source.lists = { one: [host(1), host(2), host(4)], two: [host(1), host(3)], three: [host(1)] };
    const [one, two, three] = [await integration('one', 0), await integration('two', 0), await integration('three', 1)];
    for (const each of [one, two, three]) await each.run();
    Object.assign(source.lists, { one: [host(2)], two: [host(3)] });
    const outs = await during(nb.hold('PUT', /\/resources\//), one.run(), two.run);
    assert.deepEqual([outs.map((o) => o.status), groups()], [['ok', 'ok'], ['g-prof2']]);
});

test('an adopted resource that is off still loses the access of the integration that left', seam, async (t) => {
    const { nb, source, integration, host, shared, groups } = await setupSharedHosts(t);
    nb.state.resources.push({ id: 'r-off', name: 'Off', address: host(1).address, type: 'host', enabled: false, groups: [], network_id: 'n-farm' });
    const [one, two] = [await integration('one', 0), await integration('two', 1)];
    await one.run();
    await two.run();
    source.lists.one = [host(2)];
    const plan = await one.dryRun();
    assert.deepEqual([plan.detaching, plan.removing, plan.removable], [1, 1, 2]);
    assert.equal((await one.run()).status, 'ok');
    assert.deepEqual([shared().enabled, groups()], [false, ['g-prof2']]);
});

test('an address that one integration turned off comes back on although another one took it over meanwhile', seam, async (t) => {
    const { source, integration, host, shared, groups } = await setupSharedHosts(t);
    const [one, two] = [await integration('one', 0), await integration('two', 1)];
    await one.run();
    source.lists.one = [host(2)];
    await one.run();
    await two.run();
    await one.run();
    assert.deepEqual([shared().enabled, groups()], [false, ['g-prof2']]);
    assert.equal((await one.dryRun()).summary.keep, undefined);
    source.lists.one = [host(1), host(2)];
    assert.equal((await one.run()).status, 'ok');
    assert.deepEqual([shared().enabled, groups().sort()], [true, ['g-prof', 'g-prof2']]);
});

test('open ports do not keep the access of an Addresses integration that left', seam, async (t) => {
    const { source, approve, integration, host, shared, groups } = await setupSharedHosts(t);
    const [one, two] = [await integration('one', 1), await integration('two', 1, { profileIds: [] })];
    await one.run();
    await two.run();
    source.lists.data = [rec(80, { address: host(1).address })];
    assert.equal((await approve()).created, 1);
    source.lists.one = [host(2)];
    assert.equal((await one.run()).status, 'ok');
    assert.deepEqual([shared().enabled, groups()], [true, []]);
});

test('an Addresses integration does not delete a resource whose ports are being opened', seam, async (t) => {
    const { nb, source, approve, sync, portsOf, integration, host, shared } = await setupSharedHosts(t, { removalMode: 'delete' });
    const one = await integration('one', 1);
    await one.run();
    const portsAt = (...hosts) => hosts.map((n) => rec(80, { address: host(n).address }));
    source.lists.data = portsAt(2);
    await approve();
    Object.assign(source.lists, { data: portsAt(1, 2), one: [host(2)] });
    const outs = await during(nb.hold('GET', /^\/api\/policies$/, { when: 'after' }), sync(), one.run);
    assert.deepEqual([outs.map((o) => o.status), outs[1].disabled], [['ok', 'ok'], 0]);
    assert.deepEqual([!!shared(), portsOf(host(1).address)], [true, ['80']]);
});

test('a lost answer of one Ports integration does not block another one', seam, async (t) => {
    const { nb, source, approve, second, openTo } = await setupTwo(t);
    nb.state.policies = nb.state.policies.filter((p) => p.id !== 'pol-manual');
    Object.assign(source, { data: [rec(80)], sales: [rec('all')] });
    const held = nb.hold('POST', /^\/api\/policies$/, { when: 'after' });
    const approving = approve();
    await held.reached;
    held.release('drop');
    assert.equal((await approving).failed, 1);
    assert.equal((await second.approve()).status, 'ok');
    assert.deepEqual([openTo('g-tech'), openTo('g-sales')], [['80'], ['all']]);
    assert.equal((await approve()).created, 0);
    assert.deepEqual(openTo('g-tech'), ['80']);
});

test('a resource leaving a shared integration counts towards the removal limit', seam, async (t) => {
    const { source, integration, host, groups } = await setupSharedHosts(t);
    const [one, two] = [await integration('one', 0, { maxClosePercent: 20 }), await integration('two', 1)];
    await one.run();
    await two.run();
    source.lists.one = [host(2)];
    assert.match((await one.run()).error, /disable or detach the Access Profile from 1 of 2/);
    assert.deepEqual(groups(), ['g-prof', 'g-prof2']);
});

async function setupDelete(t) {
    const world = await setupSharedHosts(t);
    const { nb, source, integration, host } = world;
    const direct = (n, over = {}) => ({ id: `pol-${n}`, name: `Only ${n}`, enabled: true, rules: [{ enabled: true, action: 'accept', protocol: 'all', sources: [{ id: 'g-tech' }], destinationResource: { id: `r-${n}` }, ...over }] });
    const add = (n, groups = []) => nb.state.resources.push({ id: `r-${n}`, name: `there before ${n}`, address: host(n).address, type: 'host', enabled: true, groups, network_id: 'n-farm' });
    nb.state.groups.push({ id: 'g-hand', name: 'By Hand' });
    add(2);
    add(4, [{ id: 'g-hand' }]);
    nb.state.policies.push(direct(2), direct('hand', { destinationResource: undefined, destinations: [{ id: 'g-hand' }] }));
    source.lists = { one: [1, 2, 4, 5].map(host), two: [host(1)], sales: [rec(80, { address: host(5).address })] };
    const one = await integration('one', 0);
    const two = await integration('two', 1);
    assert.equal((await one.run()).status, 'ok');
    assert.equal((await two.run()).status, 'ok');
    const left = () => [1, 2, 4, 5].map((n) => nb.state.resources.find((r) => r.address === host(n).address)).map((r) => r && r.groups.map((g) => g.id || g));
    return { ...world, one, two, left };
}

test('deleting an Addresses integration keeps its resources or deletes the ones nothing else uses', seam, async (t) => {
    await t.test('keep', async (sub) => {
        const { db, app, one, left, writes } = await setupDelete(sub);
        const before = [writes(), left()];
        await assert.rejects(db('deleteAutomation', one.id), /Choose whether to keep or delete/);
        await db('deleteAutomation', one.id, 'keep');
        assert.deepEqual([writes(), left()], before);
        assert.deepEqual(await app.call('sql', { text: 'SELECT * FROM automation_resources WHERE automation_id=$1', params: [one.id] }), []);
    });
    await t.test('delete', async (sub) => {
        const { nb, db, second, one, left, portsOf, host } = await setupDelete(sub);
        assert.deepEqual(await db('countDeletableResources', one.id), { resources: 2 });
        assert.equal((await second.approve()).status, 'ok');
        assert.deepEqual(await db('countDeletableResources', one.id), { resources: 1 });
        await db('deleteAutomation', one.id, 'delete');
        assert.deepEqual(left(), [['g-prof2'], undefined, ['g-hand'], []]);
        assert.deepEqual(portsOf(host(5).address), ['80']);
        assert.deepEqual(['pol-2', 'pol-hand', 'pol-prof'].map((id) => nb.state.policies.some((p) => p.id === id)), [false, true, true]);
    });
});

test('a policy of a Ports integration that was pointed at another resource by hand is not deleted with that resource', seam, async (t) => {
    const { nb, db, source, approve, one, policyOf, host } = await setupDelete(t);
    source.lists.data = [rec(80)];
    await approve();
    policyOf(IP).rules[0].destinationResource.id = 'r-2';
    await db('deleteAutomation', one.id, 'delete');
    assert.ok(policyOf(IP));
    assert.ok(nb.state.resources.some((r) => r.address === host(2).address));
});

test('a delete that NetBird did not confirm keeps the integration, turned off, and finishes the next time', seam, async (t) => {
    const { nb, db, one, left } = await setupDelete(t);
    const held = nb.hold('DELETE', /\/resources\//, { when: 'after' });
    const deleting = db('deleteAutomation', one.id, 'delete');
    await held.reached;
    held.release('drop');
    await assert.rejects(deleting, /turned off but not deleted/);
    assert.equal((await db('listAutomations')).find((a) => a.id === one.id).enabled, false);
    await db('deleteAutomation', one.id, 'delete');
    assert.deepEqual(left(), [['g-prof2'], undefined, ['g-hand'], undefined]);
    assert.equal((await db('listAutomations')).some((a) => a.id === one.id), false);
});

test('a resource whose create answer was lost is deleted with its integration', seam, async (t) => {
    const { nb, db, source, integration, host } = await setupSharedHosts(t);
    source.lists.one = [host(7)];
    const one = await integration('one', 0);
    const held = nb.hold('POST', /\/resources$/, { when: 'after' });
    const running = one.run();
    await held.reached;
    held.release('drop');
    assert.equal((await running).failed, 1);
    assert.deepEqual(await db('countDeletableResources', one.id), { resources: 1 });
    await db('deleteAutomation', one.id, 'delete');
    assert.equal(nb.state.resources.some((r) => r.address === host(7).address), false);
});

test('ports kept after their integration was deleted stay open, and no other integration removes them or their resource', seam, async (t) => {
    const { nb, db, id, source, approve, second, openTo, writes } = await setupTwo(t);
    const NEW = '203.0.113.50', SHARED = '203.0.113.51';
    Object.assign(source, { data: [rec(80, { address: NEW }), rec(81, { address: SHARED })], sales: [rec(82, { address: SHARED }), rec(83)] });
    await approve();
    await second.approve();
    const before = writes();
    await db('deleteAutomation', id, 'keep');
    assert.deepEqual([writes(), openTo('g-tech', NEW), openTo('g-tech', SHARED)], [before, ['80'], ['81']]);
    nb.state.policies = nb.state.policies.filter((p) => p.name !== `Managed Ports - ${NEW}` && p.rules[0].sources[0] !== 'g-tech');
    source.sales = [rec(83)];
    assert.equal((await second.approve()).status, 'ok');
    assert.deepEqual([NEW, SHARED].map((address) => nb.state.resources.some((r) => r.address === address)), [true, false]);
});

test('a lock waits as long as it was asked to, and the next one waits the usual time again', seam, async (t) => {
    const { app } = await setup(t);
    const parts = ['', 'resources'];
    await app.call('holdLock', { kind: 'automation', parts, name: 'other sync' });
    assert.equal(await app.call('waitForLock', { kind: 'automation', parts, waitMs: 300 }), '55P03');
    const next = app.call('waitForLock', { kind: 'automation', parts });
    await new Promise((r) => setTimeout(r, 900));
    app.release('other sync');
    assert.equal(await next, 'held');
});

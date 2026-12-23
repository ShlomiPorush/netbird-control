const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const net = require('net');

const listen = (server) => new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
const deadDb = net.createServer((socket) => socket.destroy());
const origError = console.error;
const clone = (v) => JSON.parse(JSON.stringify(v));

const ok = (body) => ({ status: 200, body: clone(body), raw: JSON.stringify(body) });
const JSON_NULL = { status: 200, body: null, raw: 'null' };
const FAILED = { status: 500, body: { message: 'internal error', code: 500 }, raw: '{"message":"internal error","code":500}' };
const UNANSWERED = { status: 0, error: 'timeout' };

const NETWORK = { id: 'n1', name: 'Office', description: 'HQ', policies: ['pol-web', 'pol-gone'] };
const RESOURCES = [
    { id: 'r-web', name: 'Web', address: '10.0.0.5', type: 'host', enabled: true, groups: [] },
    { id: 'r-db', name: 'DB', address: '10.0.0.6/32', type: 'host', enabled: true, groups: [] },
];
const POLICIES = [{
    id: 'pol-web', name: 'Web Policy', enabled: true, description: 'web',
    rules: [
        { action: 'accept', enabled: true, protocol: 'tcp', ports: ['443'], port_ranges: [{ start: 8000, end: 8080 }], sources: [{ id: 'g-staff' }], destinationResource: { id: 'r-web', type: 'host' } },
        { action: 'accept', enabled: true, protocol: 'udp', ports: [], sources: [], sourceResource: { id: 'r-db' }, destinations: [{ id: 'g-srv' }] },
    ],
}];
const ROUTERS = [{ id: 'rt-1', peer: 'p-1', enabled: true, masquerade: true, metric: 10 }];

let answers = {};
let groups = [];
let usage = null;
let getNetworkDetail, scanResourceConflicts, deleteNetworkRouter;

before(async () => {
    const dbPort = await listen(deadDb);
    Object.assign(process.env, { DB_HOST: '127.0.0.1', DB_PORT: String(dbPort), NETBIRD_API_URL: '', NETBIRD_API_TOKEN: '' });
    console.error = () => { };
    const nb = require('../lib/netbird');
    nb.netbirdReq = async (method, path) => (method === 'GET' && answers[path]) || UNANSWERED;
    nb.netbirdGet = async (path) => {
        if (path === '/api/networks/n1') return clone(NETWORK);
        if (path === '/api/groups') return clone(groups);
        return null;
    };
    nb.getUsageData = async () => clone(usage);
    const core = require('../lib/core');
    core.pool.query = async () => ({ rows: [], rowCount: 0 });
    ({ getNetworkDetail, scanResourceConflicts, deleteNetworkRouter } = require('../db'));
});

after(async () => {
    console.error = origError;
    await new Promise((r) => deadDb.close(r));
});

const answer = ({ network = ok(NETWORK), resources = ok(RESOURCES), routers = ok(ROUTERS), policies = ok(POLICIES) } = {}) => {
    answers = { '/api/networks/n1': network, '/api/networks/n1/resources': resources, '/api/networks/n1/routers': routers, '/api/policies': policies };
};

test('every list read: the detail carries the lists and all three flags are true', async () => {
    answer();
    const d = await getNetworkDetail('n1');
    assert.equal(d.name, 'Office');
    assert.deepEqual([d.resourcesListed, d.routersListed, d.policiesListed], [true, true, true]);
    assert.deepEqual(d.resources.map((r) => r.id), ['r-web', 'r-db']);
    assert.deepEqual(d.routers.map((r) => r.id), ['rt-1']);
    assert.deepEqual(d.resources[0].policies.map((p) => p.id), ['pol-web']);
});

test('a JSON null list is a valid empty list, not a failed read', async () => {
    answer({ resources: JSON_NULL, routers: JSON_NULL });
    const d = await getNetworkDetail('n1');
    assert.equal(d.resourcesListed, true);
    assert.equal(d.routersListed, true);
    assert.deepEqual(d.resources, []);
    assert.deepEqual(d.routers, []);
});

test('each failed list is flagged on its own while the other lists are still returned', async () => {
    answer({ resources: FAILED });
    let d = await getNetworkDetail('n1');
    assert.deepEqual([d.resourcesListed, d.routersListed, d.policiesListed], [false, true, true]);
    assert.deepEqual(d.resources, []);
    assert.equal(d.routers.length, 1);

    answer({ routers: UNANSWERED });
    d = await getNetworkDetail('n1');
    assert.deepEqual([d.resourcesListed, d.routersListed, d.policiesListed], [true, false, true]);
    assert.deepEqual(d.routers, []);
    assert.equal(d.resources.length, 2);

    answer({ policies: FAILED });
    d = await getNetworkDetail('n1');
    assert.deepEqual([d.resourcesListed, d.routersListed, d.policiesListed], [true, true, false]);
    assert.deepEqual(d.resources[0].policies, []);
    assert.ok(d.policies.every((p) => p.missing === true && p.enabled === false));
});

test('a network NetBird answers 404 for is missing, not listed', async () => {
    answer({ network: { status: 404, body: { message: 'network not found', code: 404 }, raw: '{"message":"network not found","code":404}' } });
    const d = await getNetworkDetail('n1');
    assert.deepEqual([d.networkListed, d.networkMissing, d.name], [false, true, '']);
});

test('a network read without an answer is neither listed nor missing', async () => {
    answer({ network: UNANSWERED });
    const d = await getNetworkDetail('n1');
    assert.deepEqual([d.networkListed, d.networkMissing], [false, false]);
});

test('network policies carry their id and each rule its resources and merged port ranges', async () => {
    answer();
    const d = await getNetworkDetail('n1');
    const [web, gone] = d.policies;
    assert.equal(web.id, 'pol-web');
    assert.equal(web.enabled, true);
    assert.equal(web.missing, undefined);
    assert.deepEqual(web.rules[0].ports, ['443', '8000-8080']);
    assert.deepEqual(web.rules[0].destinationResource, { id: 'r-web', name: 'Web', type: 'host' });
    assert.equal(web.rules[0].sourceResource, null);
    assert.deepEqual(web.rules[1].sourceResource, { id: 'r-db', name: 'DB', type: 'host' });
    assert.equal(web.rules[1].destinationResource, null);
    assert.deepEqual(web.rules[1].destinations.map((g) => g.id), ['g-srv']);
    assert.deepEqual(gone, { id: 'pol-gone', name: 'pol-gone', enabled: false, missing: true, description: '', rules: [] });
});

test('a conflict lists the real address of each resource next to the normalised one', async () => {
    groups = [{ id: 'g-staff', name: 'Staff', peers: [{ id: 'p-1' }] }];
    usage = {
        networks: [{ id: 'n1', name: 'Office', resources: ['r-a', 'r-b'] }],
        resources: [
            { id: 'r-a', name: 'A', address: '10.0.0.5', groups: [] },
            { id: 'r-b', name: 'B', address: '10.0.0.5/32', groups: [] },
        ],
        policies: ['r-a', 'r-b'].map((rid) => ({ id: `pol-${rid}`, enabled: true, rules: [{ enabled: true, sources: [{ id: 'g-staff' }], destinationResource: { id: rid } }] })),
    };
    const conflicts = await scanResourceConflicts();
    assert.equal(conflicts.length, 1);
    assert.deepEqual(conflicts[0].resources.map((r) => [r.id, r.address]), [['r-a', '10.0.0.5'], ['r-b', '10.0.0.5/32']]);
    usage.resources[0].enabled = false;
    assert.deepEqual(await scanResourceConflicts(), []);
});

test('a routing peer delete NetBird never answered is a failure, not a removal', async () => {
    await assert.rejects(deleteNetworkRouter('n1', 'rt-1', { linkWrite: true }), /Failed to delete routing peer: timeout/);
});

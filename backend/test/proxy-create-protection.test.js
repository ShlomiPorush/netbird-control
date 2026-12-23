const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const nb = require('../lib/netbird');
let writes, networks, resources, refuseServiceCreate;
const reset = () => {
    writes = [];
    refuseServiceCreate = false;
    networks = [{ id: 'netA', resources: [] }];
    resources = {};
};
const clone = (v) => JSON.parse(JSON.stringify(v));
nb.netbirdGet = async (path) => {
    let m;
    if (path === '/api/networks') return clone(networks);
    if (path === '/api/networks/resources') return Object.values(clone(resources));
    if ((m = path.match(/^\/api\/networks\/[^/]+\/resources\/(.+)$/))) return clone(resources[m[1]] || null);
    if ((m = path.match(/^\/api\/networks\/([^/]+)\/resources$/))) return clone((networks.find(n => n.id === m[1]) || { resources: [] }).resources.map(id => resources[id]));
    if (path === '/api/groups') return [];
    if (path === '/api/policies') return [];
    if (path.match(/^\/api\/networks\/[^/]+\/routers$/)) return [];
    return null;
};
let nextId = 0;
nb.netbirdPost = async (path, body) => {
    writes.push({ method: 'POST', path, body });
    if (refuseServiceCreate && path === '/api/reverse-proxies/services') return { status: 422, body: { message: 'invalid' } };
    const id = `new${++nextId}`;
    const m = path.match(/^\/api\/networks\/([^/]+)\/resources$/);
    const net = m && networks.find(n => n.id === m[1]);
    if (net) { net.resources.push(id); resources[id] = { id, name: body.name, address: body.address, enabled: true, groups: [] }; }
    return { status: 200, body: { id, type: 'domain' } };
};
const readAnswer = async (path) => {
    const body = await nb.netbirdGet(path);
    return body === null ? { status: 404, body: { message: 'not found' } } : { status: 200, body };
};
nb.netbirdReq = async (method, path, body) => {
    if (method === 'GET') return readAnswer(path);
    writes.push({ method, path, body });
    return { status: 200, body: {} };
};
nb.bustNbCaches = () => { };
nb.bustReverseProxyCache = () => { };
nb.getUsageData = async () => ({ networks: clone(networks), resources: Object.values(clone(resources)) });
const core = require('../lib/core');
core.pool.query = async () => ({ rows: [] });
const { createProxyService, exposeDockerService } = require('../db');

const canEdit = { canEditNetwork: async () => true };
const peerTarget = { type: 'peer', id: 'p1', port: 80 };
const serviceWrites = () => writes.filter(w => w.path.startsWith('/api/reverse-proxies/services'));
const isBadRequest = (re) => (e) => e.status === 400 && re.test(e.message);

test('create: the protection goes out in the one create request, and nothing updates it afterwards', async () => {
    reset();
    const password = crypto.randomBytes(12).toString('hex');
    const out = await createProxyService({
        domain: 'svc.example.com', cluster: 'c1', targets: [peerTarget],
        private: false, accessGroups: [],
        auth: { password: { enabled: true, value: password }, sso: { enabled: true, groups: ['g1'] }, pin: { enabled: false } },
        access: { allowedCidrs: ['10.0.0.0/8'], crowdsec: 'enforce' },
    });
    const sent = serviceWrites();
    assert.deepEqual(sent.map(w => `${w.method} ${w.path}`), ['POST /api/reverse-proxies/services']);
    assert.deepEqual(sent[0].body.auth.password_auth, { enabled: true, password });
    assert.deepEqual(sent[0].body.auth.bearer_auth, { enabled: true, distribution_groups: ['g1'] });
    assert.deepEqual(sent[0].body.access_restrictions, { allowed_cidrs: ['10.0.0.0/8'], crowdsec_mode: 'enforce' });
    assert.deepEqual(out.protection, ['sso', 'password', 'ip-rules', 'crowdsec-enforce']);
});

test('create: a secret turned on without a value is refused before anything is written', async () => {
    for (const auth of [{ password: { enabled: true } }, { pin: { enabled: true } }, { headers: [{ header: 'X-Key' }] }]) {
        reset();
        const targets = [{ type: 'container', networkId: 'netA', containerDomain: 'x.internal', port: 80 }];
        await assert.rejects(createProxyService({ domain: 'svc.example.com', cluster: 'c1', targets, auth }, canEdit), (e) => e.status === 400);
        assert.deepEqual(writes, []);
    }
});

test('create: malformed protection is refused, never read as no protection', async () => {
    const cases = [
        [{ access: { allowedCidrs: '10.0.0.0/8' } }, /access\.allowedCidrs must be a list/],
        [{ access: { crowdsec: 'block' } }, /access\.crowdsec must be/],
        [{ access: 'enforce' }, /access must be an object/],
        [{ auth: { password: 'secret' } }, /auth\.password must be an object/],
        [{ auth: { sso: { enabled: true, groups: 'g1' } } }, /auth\.sso\.groups must be a list/],
        [{ accessGroups: 'g1' }, /accessGroups must be a list/],
        [{ access: { allowedCidrs: [''] } }, /access\.allowedCidrs has only empty values/],
        [{ access: { blockedCountries: [' '] } }, /access\.blockedCountries has only empty values/],
        [{ auth: { sso: { enabled: true, groups: [''] } } }, /auth\.sso\.groups has only empty values/],
        [{ auth: { password: { value: 'x' } } }, /auth\.password\.enabled must be true or false/],
        [{ auth: { sso: { enabled: 'yes' } } }, /auth\.sso\.enabled must be true or false/],
        [{ auth: { link: { enabled: true } } }, /auth\.link cannot be set here/],
        [{ auth: { password: { enabled: true, value: { text: 'x' } } } }, /auth\.password\.value must be text/],
        [{ auth: { headers: [{ header: 'X-Key', value: 42 }] } }, /value of header "X-Key" must be text/],
    ];
    for (const [protection, re] of cases) {
        reset();
        await assert.rejects(createProxyService({ domain: 'svc.example.com', cluster: 'c1', targets: [peerTarget], ...protection }), isBadRequest(re));
        assert.deepEqual(writes, []);
    }
});

test('create: a blank item next to real ones is dropped, the real ones are kept', async () => {
    reset();
    await createProxyService({ domain: 'svc.example.com', cluster: 'c1', targets: [peerTarget], auth: { sso: { enabled: true, groups: ['g1', ''] } } });
    assert.deepEqual(serviceWrites()[0].body.auth.bearer_auth, { enabled: true, distribution_groups: ['g1'] });
});

test('create: a value sent with a method that is off never reaches NetBird', async () => {
    reset();
    const leaked = crypto.randomBytes(12).toString('hex');
    await createProxyService({
        domain: 'svc.example.com', cluster: 'c1', targets: [peerTarget],
        auth: { password: { enabled: false, value: leaked }, pin: { enabled: false, value: leaked }, headers: [{ header: 'X-Key', value: leaked, enabled: false }] },
    });
    assert.ok(!JSON.stringify(serviceWrites()).includes(leaked));
});

test('create: Bypass on a NetBird-Only service is refused before a container resource is created', async () => {
    reset();
    const targets = [{ type: 'container', networkId: 'netA', containerDomain: 'x.internal', port: 80, accessAction: 'bypass' }];
    await assert.rejects(createProxyService({ domain: 'svc.example.com', cluster: 'c1', targets, private: true, accessGroups: ['g1'] }, canEdit), isBadRequest(/NetBird-Only/));
    assert.deepEqual(writes, []);
});

test('create: a create NetBird refuses rolls back the container resource it needed', async () => {
    reset();
    refuseServiceCreate = true;
    const pin = String(crypto.randomInt(100000, 1000000));
    const targets = [{ type: 'container', networkId: 'netA', containerDomain: 'x.internal', port: 80 }];
    await assert.rejects(createProxyService({ domain: 'svc.example.com', cluster: 'c1', targets, auth: { pin: { enabled: true, value: pin } } }, canEdit), (e) => e.message === "Couldn't create the service in NetBird. NetBird says: invalid" && e.nbStatus === 422);
    assert.ok(writes.some(w => w.method === 'DELETE' && /\/api\/networks\/netA\/resources\//.test(w.path)));
});

test('expose: the protection goes out with the service, and bad protection is refused before the router or resource', async () => {
    reset();
    const cfg = { networkId: 'netA', containerDomain: 'app.internal', routerPeerId: 'peer1', serviceDomain: 'app.example.com', cluster: 'c1', port: 80 };
    const out = await exposeDockerService({ ...cfg, private: true, accessGroups: ['g1'] }, canEdit);
    const sent = serviceWrites();
    assert.equal(sent.length, 1);
    assert.equal(sent[0].body.private, true);
    assert.deepEqual(sent[0].body.access_groups, ['g1']);
    assert.deepEqual(out.service.protection, ['netbird-only']);

    reset();
    await assert.rejects(exposeDockerService({ ...cfg, auth: { password: { enabled: true } } }, canEdit), (e) => e.status === 400);
    assert.deepEqual(writes, []);
});

const test = require('node:test');
const assert = require('node:assert/strict');

const core = require('../lib/core');
const settings = {};
core.getSetting = async (k) => settings[k] ?? null;
core.setSetting = async (k, v) => { settings[k] = v; };
core.updateSetting = async (k, update) => { settings[k] = String(update(settings[k] ?? null)); return settings[k]; };
core.pool.query = async () => ({ rows: [] });

const nb = require('../lib/netbird');
const { runWithTenant } = nb;
nb.netbirdApiConfigured = () => true;
nb.bustNbCaches = () => { };

let state;
const writes = [];
const clone = (v) => JSON.parse(JSON.stringify(v));
const networkResources = (id) => {
    const net = state.networks.find(n => n.id === id);
    return net ? net.resources.map(rid => state.resources.find(r => r.id === rid)).filter(Boolean) : null;
};
nb.netbirdGet = async (p) => {
    let m;
    if (p === '/api/groups' || p === '/api/policies') return [];
    if (p === '/api/networks') return clone(state.networks);
    if ((m = /^\/api\/networks\/([^/]+)\/resources\/([^/]+)$/.exec(p))) return clone(state.resources.find(r => r.id === m[2]) || null);
    if ((m = /^\/api\/networks\/([^/]+)\/resources$/.exec(p))) return clone(networkResources(m[1]) || []);
    if ((m = /^\/api\/networks\/([^/]+)$/.exec(p))) return clone(state.networks.find(n => n.id === m[1]) || null);
    return [];
};
nb.netbirdReq = async (method, p, body) => {
    if (method === 'GET') {
        if (state.inventoryDown) return { status: 503, body: { message: 'unavailable' } };
        if (p === '/api/networks') return { status: 200, body: clone(state.networks) };
        if (p === '/api/networks/resources') return { status: 200, body: clone(state.resources) };
        const found = await nb.netbirdGet(p);
        return found ? { status: 200, body: found } : { status: 404, body: null };
    }
    writes.push([method, p, body]);
    return { status: 200, body: { id: 'ok', ...(body || {}) } };
};
nb.netbirdPost = async (p, body) => {
    writes.push(['POST', p, body]);
    return { status: 200, body: { id: `new-${writes.length}`, type: 'host' } };
};

const addressDns = require('../lib/address-dns');
let dnsAnswers = {};
const dnsAsked = [];
const dnsFailure = (code) => Object.assign(new Error(code), { code });
addressDns.resolve4 = async (name) => {
    dnsAsked.push(name);
    const answer = dnsAnswers[name];
    if (answer instanceof Error) throw answer;
    if (!answer) throw dnsFailure('ENOTFOUND');
    return answer;
};

const db = require('../db');

const TENANT = 't1';
const inTenant = (fn) => runWithTenant(TENANT, fn);
function reset(over = {}) {
    writes.length = 0;
    dnsAnswers = {};
    dnsAsked.length = 0;
    for (const k of Object.keys(settings)) delete settings[k];
    state = {
        networks: [
            { id: 'office', name: 'Office', resources: ['r-db', 'r-lan'] },
            { id: 'lab', name: 'Lab', resources: ['r-lab'] },
        ],
        resources: [
            { id: 'r-db', name: 'db', address: '10.0.0.5/32', enabled: true, groups: [] },
            { id: 'r-lan', name: 'office lan', address: '10.1.0.0/24', enabled: true, groups: [] },
            { id: 'r-lab', name: 'lab host', address: '192.168.50.7/32', enabled: true, groups: [] },
        ],
        ...over,
    };
}
const create = (networkId, address) => inTenant(() => db.createClientResource(networkId, { name: `new ${address}`, address, groups: [], policies: [] }));
const resourcePosts = () => writes.filter(([m, p]) => m === 'POST' && /\/resources$/.test(p));
const takenElsewhere = (e) => e.code === 'ADDRESS_TAKEN' && e.status === 400 && /another network/.test(e.message);

test('an address another network already has is refused, without naming that network', async () => {
    reset();
    await assert.rejects(create('lab', '10.0.0.5'), (e) => takenElsewhere(e) && !/Office|db/.test(e.message));
    assert.deepEqual(resourcePosts(), []);
});

test('a host inside another network\'s range, and a range covering another network\'s host, are both refused', async () => {
    reset();
    await assert.rejects(create('lab', '10.1.0.20'), takenElsewhere);
    await assert.rejects(create('lab', '10.0.0.0/8'), takenElsewhere);
    assert.deepEqual(resourcePosts(), []);
});

test('an address no other network uses is added', async () => {
    reset();
    await create('lab', '192.168.60.1');
    assert.equal(resourcePosts().length, 1);
});

test('a network that allows addresses from other networks accepts them, and only that network', async () => {
    reset();
    await inTenant(() => db.setNetworkAllowCrossNetwork('lab', true));
    await create('lab', '10.0.0.5');
    assert.equal(resourcePosts().length, 1);
    await assert.rejects(create('office', '192.168.50.7'), takenElsewhere);
    const lab = (await inTenant(() => db.getNetworks())).find(n => n.id === 'lab');
    assert.equal(lab.allowCrossNetwork, true);
});

test('the setting is kept per account', async () => {
    reset();
    await inTenant(() => db.setNetworkAllowCrossNetwork('lab', true));
    const mainLab = (await db.getNetworks()).find(n => n.id === 'lab');
    assert.equal(mainLab.allowCrossNetwork, false);
});

test('allowing duplicates inside a network does not allow addresses from other networks', async () => {
    reset();
    await inTenant(() => db.setNetworkAllowDuplicates('lab', true));
    await assert.rejects(create('lab', '10.0.0.5'), takenElsewhere);
});

test('a duplicate inside the same network is still refused with its own message', async () => {
    reset();
    await assert.rejects(create('office', '10.0.0.5'), (e) => e.code === 'ADDRESS_TAKEN' && /in this network: "db"/.test(e.message));
});

test('when NetBird cannot list the resources, nothing is written', async () => {
    reset({ inventoryDown: true });
    await assert.rejects(create('lab', '192.168.60.1'), (e) => e.code === 'ADDRESS_CHECK_UNAVAILABLE');
    assert.deepEqual(resourcePosts(), []);
});

test('editing a resource that already overlaps another network works while its address stays the same', async () => {
    reset();
    state.networks[1].resources.push('r-legacy');
    state.resources.push({ id: 'r-legacy', name: 'legacy', address: '10.0.0.5', enabled: true, groups: [] });
    await inTenant(() => db.editResource('lab', 'r-legacy', { name: 'renamed', address: '10.0.0.5/32', groups: [] }));
    assert.equal(writes.filter(([m]) => m === 'PUT').length, 1);
    await assert.rejects(inTenant(() => db.editResource('lab', 'r-legacy', { name: 'renamed', address: '10.1.0.9', groups: [] })), takenElsewhere);
});

test('editing a resource to an address another network has is refused', async () => {
    reset();
    await assert.rejects(inTenant(() => db.editResource('lab', 'r-lab', { name: 'lab host', address: '10.0.0.5', groups: [] })), takenElsewhere);
    assert.equal(writes.filter(([m]) => m === 'PUT').length, 0);
});

test('a moved resource is not refused because of its own original', async () => {
    reset();
    await inTenant(() => db.moveResources('office', ['r-db'], 'lab'));
    assert.equal(resourcePosts().length, 1, 'the copy was created in the target network');
});

test('moving a resource next to an overlapping address in a third network is refused', async () => {
    reset();
    state.networks.push({ id: 'dmz', name: 'DMZ', resources: ['r-dmz'] });
    state.resources.push({ id: 'r-dmz', name: 'dmz host', address: '172.16.0.4/32', enabled: true, groups: [] });
    state.resources.push({ id: 'r-wide', name: 'wide', address: '172.16.0.0/24', enabled: true, groups: [] });
    state.networks[0].resources.push('r-wide');
    const out = await inTenant(() => db.moveResources('office', ['r-wide'], 'lab'));
    assert.deepEqual(resourcePosts(), []);
    assert.match(JSON.stringify(out), /another network/);
});

test('the pending-write step runs only after the address checks pass, just before the write', async () => {
    const createWith = (networkId, address) => {
        const seen = [];
        const run = inTenant(() => db.createClientResource(networkId, { name: `new ${address}`, address, groups: [], policies: [] }, {
            beforeWrite: async () => { seen.push(resourcePosts().length); },
        }));
        return { seen, run };
    };
    reset();
    const refused = createWith('lab', '10.0.0.5');
    await assert.rejects(refused.run, takenElsewhere);
    assert.deepEqual(refused.seen, []);
    reset({ inventoryDown: true });
    const unchecked = createWith('lab', '192.168.60.1');
    await assert.rejects(unchecked.run, (e) => e.code === 'ADDRESS_CHECK_UNAVAILABLE');
    assert.deepEqual(unchecked.seen, []);
    reset();
    const allowed = createWith('lab', '192.168.60.1');
    await allowed.run;
    assert.deepEqual(allowed.seen, [0]);
    assert.equal(resourcePosts().length, 1);
});

const addTo = (networkId, resource) => {
    state.networks.find(n => n.id === networkId).resources.push(resource.id);
    state.resources.push({ enabled: true, groups: [], ...resource });
};

test('a name that resolves into another network\'s address is refused', async () => {
    reset();
    dnsAnswers['files.example.test'] = ['10.1.0.40'];
    await assert.rejects(create('lab', 'files.example.test'), takenElsewhere);
    assert.deepEqual(resourcePosts(), []);
});

test('an address that a name in another network resolves to is refused', async () => {
    reset();
    addTo('office', { id: 'r-wiki', name: 'wiki', address: 'wiki.example.test' });
    dnsAnswers['wiki.example.test'] = ['172.20.0.9'];
    await assert.rejects(create('lab', '172.20.0.9'), takenElsewhere);
    await assert.rejects(create('lab', '172.20.0.0/24'), takenElsewhere);
    assert.deepEqual(resourcePosts(), []);
});

test('two names that resolve to the same address in different networks are refused', async () => {
    reset();
    addTo('office', { id: 'r-wiki', name: 'wiki', address: 'wiki.example.test' });
    dnsAnswers['wiki.example.test'] = ['172.20.0.9', '172.20.0.10'];
    dnsAnswers['docs.example.test'] = ['172.20.0.10'];
    await assert.rejects(create('lab', 'docs.example.test'), takenElsewhere);
    assert.deepEqual(resourcePosts(), []);
});

test('a name that resolves elsewhere is added', async () => {
    reset();
    addTo('office', { id: 'r-wiki', name: 'wiki', address: 'wiki.example.test' });
    dnsAnswers['wiki.example.test'] = ['172.20.0.9'];
    dnsAnswers['docs.example.test'] = ['172.20.0.11'];
    await create('lab', 'docs.example.test');
    assert.equal(resourcePosts().length, 1);
});

test('when DNS does not answer for the new name, nothing is written', async () => {
    reset();
    dnsAnswers['files.example.test'] = dnsFailure('ETIMEOUT');
    await assert.rejects(create('lab', 'files.example.test'), (e) => e.code === 'ADDRESS_DNS_UNAVAILABLE' && e.status === 502);
    dnsAnswers['files.example.test'] = dnsFailure('ESERVFAIL');
    await assert.rejects(create('lab', 'files.example.test'), (e) => e.code === 'ADDRESS_DNS_UNAVAILABLE');
    assert.deepEqual(resourcePosts(), []);
});

test('a new name that does not exist yet is added', async () => {
    reset();
    dnsAnswers['later.example.test'] = dnsFailure('ENODATA');
    await create('lab', 'later.example.test');
    await create('lab', 'missing.example.test');
    assert.equal(resourcePosts().length, 2);
});

test('a name in another network that DNS cannot answer for does not block the write', async () => {
    reset();
    addTo('office', { id: 'r-wiki', name: 'wiki', address: 'wiki.example.test' });
    dnsAnswers['wiki.example.test'] = dnsFailure('ETIMEOUT');
    await create('lab', '172.20.0.9');
    assert.equal(resourcePosts().length, 1);
});

test('a network that allows addresses from other networks does not look up names', async () => {
    reset();
    addTo('office', { id: 'r-wiki', name: 'wiki', address: 'wiki.example.test' });
    dnsAnswers['wiki.example.test'] = ['172.20.0.9'];
    await inTenant(() => db.setNetworkAllowCrossNetwork('lab', true));
    await create('lab', '172.20.0.9');
    assert.deepEqual(dnsAsked, []);
    assert.equal(resourcePosts().length, 1);
});

test('the same name is looked up once per check', async () => {
    reset();
    addTo('office', { id: 'r-wiki', name: 'wiki', address: 'wiki.example.test' });
    addTo('office', { id: 'r-wiki2', name: 'wiki again', address: 'WIKI.example.test' });
    dnsAnswers['wiki.example.test'] = ['172.20.0.9'];
    await create('lab', '172.20.0.50');
    assert.deepEqual(dnsAsked, ['wiki.example.test']);
});

test('a moved name is not refused because of its own original', async () => {
    reset();
    addTo('office', { id: 'r-wiki', name: 'wiki', address: 'wiki.example.test' });
    dnsAnswers['wiki.example.test'] = ['172.20.0.9'];
    await inTenant(() => db.moveResources('office', ['r-wiki'], 'lab'));
    assert.equal(resourcePosts().length, 1);
});

const wildcardRefused = (e) => e.code === 'WILDCARD_NOT_ALLOWED' && e.status === 403;

test('a wildcard address is refused unless the caller may manage all networks', async () => {
    reset();
    await assert.rejects(create('lab', '*.example.test'), wildcardRefused);
    await inTenant(() => db.createClientResource('lab', { name: 'all', address: '*.example.test', groups: [], policies: [] }, { wildcardAllowed: true }));
    assert.equal(resourcePosts().length, 1);
    assert.deepEqual(dnsAsked, []);
});

test('the wildcard rule holds in a network that allows every kind of duplicate', async () => {
    reset();
    await inTenant(() => db.setNetworkAllowDuplicates('lab', true));
    await inTenant(() => db.setNetworkAllowCrossNetwork('lab', true));
    await assert.rejects(create('lab', '*.example.test'), wildcardRefused);
    await assert.rejects(inTenant(() => db.editResource('lab', 'r-lab', { name: 'lab host', address: '*.example.test', groups: [] })), wildcardRefused);
    assert.deepEqual(resourcePosts(), []);
    assert.equal(writes.filter(([m]) => m === 'PUT').length, 0);
});

test('an existing wildcard resource can still be edited while its address stays the same', async () => {
    reset();
    addTo('lab', { id: 'r-all', name: 'all', address: '*.example.test' });
    await inTenant(() => db.editResource('lab', 'r-all', { name: 'renamed', address: '*.EXAMPLE.test', groups: [] }));
    assert.equal(writes.filter(([m]) => m === 'PUT').length, 1);
    await assert.rejects(inTenant(() => db.editResource('lab', 'r-all', { name: 'renamed', address: '*.other.test', groups: [] })), wildcardRefused);
});

test('a wildcard in another network still covers a name under it', async () => {
    reset();
    addTo('office', { id: 'r-all', name: 'all', address: '*.example.test' });
    await assert.rejects(create('lab', 'files.example.test'), takenElsewhere);
});

test('a name written in another script is looked up and checked like any other', async () => {
    reset();
    dnsAnswers['xn--6dbbec0c.xn--4dbrk0ce'] = ['10.1.0.40'];
    await assert.rejects(create('lab', 'דוגמה.ישראל'), takenElsewhere);
    reset();
    dnsAnswers['xn--6dbbec0c.xn--4dbrk0ce'] = ['172.20.0.40'];
    addTo('office', { id: 'r-he', name: 'hebrew', address: 'דוגמה.ישראל' });
    await assert.rejects(create('lab', '172.20.0.40'), takenElsewhere);
    assert.deepEqual(resourcePosts(), []);
});

test('the record of overlaps already seen is never exported with the settings', async () => {
    const realQuery = core.pool.query;
    core.pool.query = async (sql) => (/FROM app_settings/.test(sql)
        ? { rows: [{ key: 'address_overlaps_seen', value: '[]' }, { key: 'address_overlaps_seen:t1', value: '[]' }, { key: 'network_allow_cross_network', value: '[]' }] }
        : { rows: [] });
    try {
        const exported = await db.exportAppSettings();
        assert.deepEqual(Object.keys(exported.settings), ['network_allow_cross_network']);
    } finally {
        core.pool.query = realQuery;
    }
});

test('the overlap scan stops when the saved list of networks that allow other networks is unreadable', async () => {
    reset();
    settings['network_allow_cross_network:t1'] = '{"lab":true}';
    await assert.rejects(inTenant(() => db.checkAddressOverlaps()), /not a list/);
    assert.equal(settings['address_overlaps_seen:t1'], undefined);
});

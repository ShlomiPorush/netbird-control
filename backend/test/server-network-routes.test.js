const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { ssoServer } = require('./helpers/sso-server');

const h = ssoServer();
const TENANT = 'tenant-1';
const USERS = {
    admin: { role: 'admin' },
    editor: { groups: ['g-edit'] },
    'editor-trouble': { groups: ['g-edit'], perms: ['troubleshoot.all'] },
    'editor-peers': { groups: ['g-edit'], perms: ['peers.all'] },
    manager: { perms: ['networks.manage'] },
    support: { perms: ['tenants.support'] },
    'proxy-editor': { groups: ['g-edit'], perms: ['proxy.manage'] },
};
const GRANTS = {
    n1: [
        { id: 'g-edit', access: 'edit', policySource: true },
        { id: 'g-edit-only', access: 'edit', policySource: false },
        { id: 'g-src', access: 'source', policySource: false },
    ],
    n2: [{ id: 'g-edit', access: 'edit', policySource: true }],
};
const PEERS = [
    { id: 'p-own', user_id: 'editor' },
    { id: 'p-suffix', user_id: 'azure|editor' },
    { id: 'p-other', user_id: 'someone-else' },
];
const NB_GROUPS = [{ id: 'nb-g-edit', name: 'Edit' }, { id: 'nb-g-edit-only', name: 'Edit Only' }, { id: 'nb-g-src', name: 'Source' }, { id: 'nb-other', name: 'Other' }];
const peerOwners = [];
const routersCreated = [];
const resourcesCreated = [];
const exposed = [];
const toggles = [];

before(async () => {
    await h.start({
        beforeRequire(db) {
            const core = require('../lib/core');
            core.pool.query = async () => ({ rows: [], rowCount: 0 });
            core.pool.connect = async () => ({ query: core.pool.query, release() { } });
            const realPerms = db.resolveFeaturePerms;
            Object.assign(db, {
                ensureUsersFresh: async () => { },
                ensurePeersFresh: async () => { },
                resolveViewer: async (oid) => (USERS[oid] ? { user_id: oid, role: USERS[oid].role || 'user', name: oid, email: `${oid}@example.com`, auto_groups: USERS[oid].groups || [] } : null),
                fetchUserGroups: async () => [],
                resolveFeaturePerms: (a) => ({ ...realPerms(a), ...Object.fromEntries(((USERS[a.userId] || {}).perms || []).map((p) => [p, true])) }),
                getUserPeerGroupIds: async () => [],
                getApproverGroupIds: () => [],
                isActiveDelegate: async () => false,
                listMspSwitcher: async () => [{ id: TENANT }],
                listMspTenants: async () => [],
                tenantAccessError: async () => '',
                getAllGrants: async () => GRANTS,
                getNetworks: async () => [{ id: 'n1', name: 'Office' }, { id: 'n2', name: 'Lab' }],
                getAdGroups: async () => [],
                getAllPeers: async (owner) => {
                    peerOwners.push(owner);
                    return PEERS.filter((p) => !owner || p.user_id === owner || p.user_id.endsWith('|' + owner)).map((p) => ({ ...p }));
                },
                createNetworkRouter: async (networkId, body) => { routersCreated.push({ networkId, ...body }); return { id: 'rt-new' }; },
                resolveGrantGroups: async (ids) => ids.map((id) => NB_GROUPS.find((g) => g.id === `nb-${id}`)).filter(Boolean),
                getNetbirdGroups: async () => NB_GROUPS.map((g) => ({ ...g })),
                getNetworkDefaultProfiles: async () => [],
                getBlocklist: async () => [],
                createClientResource: async (networkId, body, options = {}) => {
                    if (body.address.startsWith('*.') && !options.wildcardAllowed) throw Object.assign(new Error('wildcard refused'), { status: 403 });
                    resourcesCreated.push({ networkId, ...body });
                    return { resource: { id: 'r-new' } };
                },
                recordAudit: async () => { },
                setNetworkAllowDuplicates: async (id, allowed) => { toggles.push(['allowDuplicates', id, allowed]); },
                setNetworkAllowCrossNetwork: async (id, allowed) => { toggles.push(['allowCrossNetwork', id, allowed]); },
                exposeDockerService: async (cfg) => { exposed.push(cfg.routerPeerId || ''); return { service: { protection: [] }, resourceId: 'r-new', routerId: cfg.routerPeerId ? 'rt-new' : null }; },
            });
        },
    });
});
after(() => h.stop());

const addRouter = (who, body, headers) => h.call(who, 'POST', '/api/networks/n1/routers', body, headers);
const inTenant = { 'x-tenant-account': TENANT };

test('a grant editor adds only a peer the peers list shows them, and no peer group', async () => {
    peerOwners.length = 0; routersCreated.length = 0;
    for (const peer of ['p-own', 'p-suffix']) {
        const r = await addRouter('editor', { peer });
        assert.equal(r.status, 200, `${peer}: ${r.text}`);
    }
    assert.deepEqual(peerOwners, ['editor', 'editor']);
    assert.deepEqual(routersCreated.map((x) => x.peer), ['p-own', 'p-suffix']);

    routersCreated.length = 0;
    const other = await addRouter('editor', { peer: 'p-other' });
    assert.equal(other.status, 403, other.text);
    assert.equal(other.json.error, 'You can only add your own devices as routing peers.');
    const groups = await addRouter('editor', { peerGroups: ['nb-g-edit'] });
    assert.equal(groups.status, 403, groups.text);
    assert.equal(groups.json.error, 'Only admins and network managers can add a peer group as a routing peer.');
    assert.deepEqual(routersCreated, []);
});

test('Troubleshoot All Peers does not widen which peers a grant editor may add', async () => {
    routersCreated.length = 0;
    const list = await h.call('editor-trouble', 'GET', '/api/peers?own=1');
    assert.equal(list.status, 200, list.text);
    assert.equal(list.json.length, PEERS.length);
    const r = await addRouter('editor-trouble', { peer: 'p-other' });
    assert.equal(r.status, 403, r.text);
    assert.deepEqual(routersCreated, []);
});

test('View All Peers lets a grant editor add any peer, but still no peer group', async () => {
    routersCreated.length = 0;
    assert.equal((await addRouter('editor-peers', { peer: 'p-other' })).status, 200);
    assert.equal((await addRouter('editor-peers', { peerGroups: ['nb-g-edit'] })).status, 403);
    assert.deepEqual(routersCreated.map((x) => x.peer), ['p-other']);
});

test('admins, network managers and Tenant Support in a tenant add any peer or peer group', async () => {
    for (const [who, headers] of [['admin'], ['manager'], ['support', inTenant]]) {
        peerOwners.length = 0; routersCreated.length = 0;
        const peer = await addRouter(who, { peer: 'p-other' }, headers);
        assert.equal(peer.status, 200, `${who} peer: ${peer.text}`);
        const groups = await addRouter(who, { peerGroups: ['nb-g-edit'] }, headers);
        assert.equal(groups.status, 200, `${who} groups: ${groups.text}`);
        assert.deepEqual(peerOwners, [], `${who} is not checked against a peer owner`);
        assert.deepEqual(routersCreated.map((x) => x.peer || x.peerGroups.join()), ['p-other', 'nb-g-edit']);
    }
});

test('Tenant Support outside a tenant is a regular user and is refused', async () => {
    const r = await addRouter('support', { peer: 'p-other' });
    assert.equal(r.status, 403, r.text);
});

const options = async (who, network) => {
    const r = await h.call(who, 'GET', `/api/networks/${network}/policy-options`);
    assert.equal(r.status, 200, `${who} ${network}: ${r.text}`);
    return r.json;
};
const ids = (groups) => groups.map((g) => g.id);

test('policy options keep their groups and add the policy sources the save will accept', async () => {
    const admin = await options('admin', 'n1');
    assert.equal(admin.canChoose, true);
    assert.deepEqual(ids(admin.groups), ids(NB_GROUPS));
    assert.deepEqual(admin.defaultIds, ['nb-g-edit']);
    assert.deepEqual({ ...admin.policySources, groups: ids(admin.policySources.groups) }, { canChoose: true, groups: ids(NB_GROUPS), defaultIds: ['nb-g-edit'] });

    const manager = await options('manager', 'n1');
    assert.equal(manager.canChoose, true);
    assert.deepEqual(ids(manager.groups), ids(NB_GROUPS));
    assert.deepEqual({ ...manager.policySources, groups: ids(manager.policySources.groups) }, { canChoose: true, groups: ['nb-g-edit', 'nb-g-src'], defaultIds: ['nb-g-edit'] });
    const managerLocked = await options('manager', 'n2');
    assert.deepEqual({ ...managerLocked.policySources, groups: ids(managerLocked.policySources.groups) }, { canChoose: false, groups: ['nb-g-edit'], defaultIds: ['nb-g-edit'] });

    const editor = await options('editor', 'n1');
    assert.equal(editor.canChoose, true);
    assert.deepEqual(ids(editor.groups), ['nb-g-edit', 'nb-g-src']);
    assert.deepEqual({ ...editor.policySources, groups: ids(editor.policySources.groups) }, { canChoose: true, groups: ['nb-g-edit', 'nb-g-src'], defaultIds: ['nb-g-edit'] });
    const editorLocked = await options('editor', 'n2');
    assert.equal(editorLocked.canChoose, false);
    assert.deepEqual(ids(editorLocked.groups), ['nb-g-edit']);
    assert.deepEqual({ ...editorLocked.policySources, groups: ids(editorLocked.policySources.groups) }, { canChoose: false, groups: ['nb-g-edit'], defaultIds: ['nb-g-edit'] });

    const support = await h.call('support', 'GET', '/api/networks/n1/policy-options', undefined, inTenant);
    assert.equal(support.status, 200, support.text);
    assert.equal(support.json.policySources.canChoose, true);
    assert.deepEqual(ids(support.json.policySources.groups), ids(NB_GROUPS));
});

test('a resource save keeps exactly the sources the policy-source view offers', async () => {
    const save = async (who, sources) => {
        resourcesCreated.length = 0;
        const r = await h.call(who, 'POST', '/api/networks/n1/resources', { name: 'Web', address: '10.0.0.5', policies: [{ sources, protocol: 'all' }] });
        assert.equal(r.status, 200, `${who}: ${r.text}`);
        return resourcesCreated[0].policies[0].sources;
    };
    for (const who of ['admin', 'manager', 'editor']) {
        const view = (await options(who, 'n1')).policySources;
        for (const pick of ['nb-other', 'nb-g-src', 'nb-g-edit-only']) {
            const offered = ids(view.groups).includes(pick);
            assert.deepEqual(await save(who, [pick]), offered ? [pick] : view.defaultIds, `${who} picks ${pick}`);
        }
    }
});

test('admins get each grant with its Policy Source flag in the networks list', async () => {
    const r = await h.call('admin', 'GET', '/api/networks');
    assert.equal(r.status, 200, r.text);
    const n1 = r.json.find((n) => n.id === 'n1');
    assert.deepEqual(n1.grants.map((g) => [g.id, g.access, g.policySource]), [
        ['g-edit', 'edit', true], ['g-edit-only', 'edit', false], ['g-src', 'source', false],
    ]);
});

test('the network detail answers with the lists it could read and flags the one it could not', async () => {
    Object.assign(h.netbird.answers, {
        '/api/networks/n1': { id: 'n1', name: 'Office', policies: [] },
        '/api/networks/n1/resources': [{ id: 'r1', name: 'Web', address: '10.0.0.5' }],
        '/api/networks/n1/routers': { message: 'internal error', code: 500 },
        '/api/policies': [],
    });
    try {
        const r = await h.call('editor', 'GET', '/api/networks/n1/detail');
        assert.equal(r.status, 200, r.text);
        assert.deepEqual(r.json.resources.map((x) => x.id), ['r1']);
        assert.deepEqual(r.json.routers, []);
        assert.deepEqual([r.json.resourcesListed, r.json.routersListed, r.json.policiesListed], [true, false, true]);
    } finally {
        for (const k of ['/api/networks/n1', '/api/networks/n1/resources', '/api/networks/n1/routers', '/api/policies']) delete h.netbird.answers[k];
    }
});

test('the network detail answers 502 when NetBird returns no network body', async () => {
    Object.assign(h.netbird.answers, {
        '/api/networks/n1': null,
        '/api/networks/n1/resources': [],
        '/api/networks/n1/routers': [],
        '/api/policies': [],
    });
    try {
        const r = await h.call('editor', 'GET', '/api/networks/n1/detail');
        assert.equal(r.status, 502, r.text);
        assert.equal(r.json.error, "NetBird didn't answer for this network.");
    } finally {
        for (const k of ['/api/networks/n1', '/api/networks/n1/resources', '/api/networks/n1/routers', '/api/policies']) delete h.netbird.answers[k];
    }
});

test('Expose Docker Container takes any routing peer under Manage Reverse Proxy', async () => {
    peerOwners.length = 0; exposed.length = 0;
    const r = await h.call('proxy-editor', 'POST', '/api/reverse-proxy-services/expose-container',
        { networkId: 'n1', containerDomain: 'app.internal', serviceDomain: 'app.example.com', cluster: 'c1', port: 80, routerPeerId: 'p-other' });
    assert.equal(r.status, 200, r.text);
    assert.deepEqual(exposed, ['p-other']);
    assert.deepEqual(peerOwners, []);
});

test('only network managers change the address settings, and only with true or false', async () => {
    toggles.length = 0;
    const put = (who, body) => h.call(who, 'PUT', '/api/networks/n1', body);
    assert.equal((await put('editor', { allowCrossNetwork: true })).status, 403);
    for (const value of ['false', 0, null]) {
        assert.equal((await put('manager', { allowCrossNetwork: value })).status, 400, JSON.stringify(value));
    }
    assert.deepEqual(toggles, []);
    assert.equal((await put('manager', { allowCrossNetwork: false })).status, 200);
    assert.deepEqual(toggles, [['allowCrossNetwork', 'n1', false]]);
});

test('only admins, network managers and Tenant Support in a tenant may add a wildcard address', async () => {
    const add = (who, headers) => h.call(who, 'POST', '/api/networks/n1/resources', { name: 'All', address: '*.example.test' }, headers);
    resourcesCreated.length = 0;
    const editor = await add('editor');
    assert.equal(editor.status, 403, editor.text);
    assert.equal(editor.json.error, 'wildcard refused');
    assert.deepEqual(resourcesCreated, []);
    for (const [who, headers] of [['admin'], ['manager'], ['support', inTenant]]) {
        const r = await add(who, headers);
        assert.equal(r.status, 200, `${who}: ${r.text}`);
    }
    assert.equal(resourcesCreated.length, 3);
});

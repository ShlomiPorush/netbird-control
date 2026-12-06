const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const util = require('node:util');
const { ssoServer } = require('./helpers/sso-server');

const h = ssoServer();
const audits = [];

before(async () => {
    await h.start({
        beforeRequire(d) {
            const core = require('../lib/core');
            core.pool.query = async () => ({ rows: [] });
            Object.assign(d, {
                ensureUsersFresh: async () => { },
                ensurePeersFresh: async () => { },
                resolveViewer: async (oid) => ({ user_id: oid, role: 'admin', name: oid, email: `${oid}@example.com`, auto_groups: [] }),
                fetchUserGroups: async () => [],
                getUserPeerGroupIds: async () => [],
                getApproverGroupIds: () => [],
                isActiveDelegate: async () => false,
                resolveFeaturePerms: () => ({ 'proxy.manage': true }),
                getAllGrants: async () => ({}),
                recordAudit: async (entry) => { audits.push(entry); },
            });
        },
    });
    h.netbird.answers['/api/reverse-proxies/services'] = { id: 'svc-1' };
});
after(() => h.stop());

const created = () => h.netbird.seen.filter(s => s === 'POST /api/reverse-proxies/services');

test('the old create paths are gone, so a page from before this change creates nothing', async () => {
    const before = created().length;
    for (const path of ['/api/reverse-proxy-services', '/api/reverse-proxy-services/expose-docker']) {
        const r = await h.call('admin', 'POST', path, { domain: 'svc.example.com', cluster: 'c1', target: { type: 'peer', id: 'p1', port: 80 } });
        assert.equal(r.status, 404, `${path}: ${r.text}`);
    }
    assert.equal(created().length, before);
});

test('create: protected in one request, refused with 400 when the protection is malformed', async () => {
    const before = created().length;
    const password = crypto.randomBytes(12).toString('hex');
    const ok = await h.call('admin', 'POST', '/api/reverse-proxy-services/create', {
        domain: 'svc.example.com', cluster: 'c1', target: { type: 'peer', id: 'p1', port: 80 },
        auth: { password: { enabled: true, value: password } },
    });
    assert.equal(ok.status, 200, ok.text);
    assert.deepEqual(ok.json.protection, ['password']);
    assert.equal(created().length, before + 1);
    const entry = audits.find(a => a.action === 'proxy.create');
    assert.ok(entry, 'the create is audited');
    assert.match(JSON.stringify(entry), /"protection":"password"/);
    assert.ok(!JSON.stringify(audits).includes(password));

    const bad = await h.call('admin', 'POST', '/api/reverse-proxy-services/create', {
        domain: 'svc2.example.com', cluster: 'c1', target: { type: 'peer', id: 'p1', port: 80 },
        access: { allowedCidrs: '10.0.0.0/8' },
    });
    assert.equal(bad.status, 400, bad.text);
    assert.equal(created().length, before + 1);
});

const SERVICES = '/api/reverse-proxies/services';
const captureConsole = () => {
    const lines = [];
    const saved = { error: console.error, warn: console.warn, log: console.log };
    for (const k of Object.keys(saved)) console[k] = (...args) => lines.push(util.format(...args));
    return { lines, restore: () => Object.assign(console, saved) };
};

test('create: the audit reads the first of the sent targets and counts them', async () => {
    audits.length = 0;
    const r = await h.call('admin', 'POST', '/api/reverse-proxy-services/create', {
        domain: 'two.example.com', cluster: 'c1',
        targets: [{ type: 'peer', target_type: 'peer', id: 'p1', port: 8443, protocol: 'https' }, { type: 'peer', target_type: 'peer', id: 'p2', port: 80, path: '/b' }],
    });
    assert.equal(r.status, 200, r.text);
    const entry = audits.find(a => a.action === 'proxy.create');
    assert.deepEqual({ targetType: entry.meta.targetType, port: entry.meta.port, protocol: entry.meta.protocol, targets: entry.meta.targets }, { targetType: 'peer', port: 8443, protocol: 'https', targets: 2 });
});

test('a NetBird refusal shows its reason with the sent secrets masked, in the answer and the server log', async () => {
    const secret = crypto.randomBytes(16).toString('hex');
    const echo = { message: `invalid auth: ${secret}` };
    const stored = { id: 'svc-9', domain: 'nine.example.com', mode: 'http', enabled: true, proxy_cluster: 'c1', targets: [{ target_type: 'peer', target_id: 'p1', port: 80, protocol: 'http', enabled: true }], auth: {} };
    const keep = h.netbird.answers[SERVICES];
    h.netbird.answers[SERVICES] = () => ({ status: 400, body: echo });
    h.netbird.answers[`${SERVICES}/svc-9`] = (method) => (method === 'GET' ? { status: 200, body: stored } : { status: 422, body: echo });
    const out = captureConsole();
    let create, update;
    try {
        create = await h.call('admin', 'POST', '/api/reverse-proxy-services/create', {
            domain: 'secret.example.com', cluster: 'c1', target: { type: 'peer', id: 'p1', port: 80 },
            auth: { password: { enabled: true, value: secret } },
        });
        update = await h.call('admin', 'PUT', '/api/reverse-proxy-services/svc-9', { auth: { headers: [{ header: 'X-Key', value: secret }] } });
    } finally {
        out.restore();
        h.netbird.answers[SERVICES] = keep;
    }
    assert.deepEqual([create.status, create.json], [502, { error: "Couldn't create the service in NetBird. NetBird says: invalid auth: ***", nbStatus: 400 }]);
    assert.deepEqual([update.status, update.json], [502, { error: "Couldn't save the service in NetBird. NetBird says: invalid auth: ***", nbStatus: 422 }]);
    assert.ok(!create.text.includes(secret) && !update.text.includes(secret));
    assert.ok(out.lines.some(l => l.includes('invalid auth: ***')), out.lines.join('\n'));
    assert.ok(!out.lines.join('\n').includes(secret), out.lines.join('\n'));
});

test('a refusal masks every sent secret before it is shortened, longest first, so no part of a secret is shown', async () => {
    const long = crypto.randomBytes(24).toString('hex');
    const short = long.slice(10, 30);
    const fragments = (s) => Array.from({ length: s.length - 5 }, (_, i) => s.slice(i, i + 6));
    const echo = { message: `${'z'.repeat(280)}${long} and ${short}` };
    const keep = h.netbird.answers[SERVICES];
    h.netbird.answers[SERVICES] = () => ({ status: 400, body: echo });
    const out = captureConsole();
    let create;
    try {
        create = await h.call('admin', 'POST', '/api/reverse-proxy-services/create', {
            domain: 'mask.example.com', cluster: 'c1', target: { type: 'peer', id: 'p1', port: 80 },
            auth: { password: { enabled: true, value: short }, headers: [{ header: 'X-Key', value: long }] },
        });
    } finally {
        out.restore();
        h.netbird.answers[SERVICES] = keep;
    }
    assert.equal(create.status, 502, create.text);
    assert.match(create.json.error, /^Couldn't create the service in NetBird\. NetBird says: z+\*\*\* and \*\*\*$/);
    const seen = [create.text, ...out.lines].join('\n');
    for (const piece of [...fragments(long), ...fragments(short)]) assert.ok(!seen.includes(piece), `fragment ${piece} leaked: ${seen}`);
});

test('delete: a resource left behind is answered and audited, and a 404 on the delete is not audited', async () => {
    const stored = { id: 'svc-d', domain: 'd.example.com', mode: 'http', enabled: true, proxy_cluster: 'c1', targets: [{ target_type: 'domain', target_id: 'r-left', port: 80, protocol: 'http', enabled: true }], auth: {} };
    let deleteAnswer = { status: 200, body: {} };
    const keep = h.netbird.answers[SERVICES];
    h.netbird.answers[SERVICES] = [];
    h.netbird.answers[`${SERVICES}/svc-d`] = (method) => (method === 'GET' ? { status: 200, body: stored } : deleteAnswer);
    h.netbird.answers['/api/networks'] = [{ id: 'n-left', name: 'Left', resources: ['r-left'] }];
    h.netbird.answers['/api/networks/n-left/resources/r-left'] = (method) => (method === 'GET'
        ? { status: 200, body: { id: 'r-left', name: 'left.internal', address: 'left.internal', groups: [] } }
        : { status: 403, body: { message: 'in use' } });
    try {
        audits.length = 0;
        const r = await h.call('admin', 'DELETE', '/api/reverse-proxy-services/svc-d');
        assert.equal(r.status, 200, r.text);
        assert.deepEqual({ cleaned: r.json.cleanedResources, failed: r.json.failedResources }, { cleaned: [], failed: ['left.internal'] });
        const entry = audits.find(a => a.action === 'proxy.delete');
        assert.ok(entry, 'the delete is audited');
        assert.equal(entry.meta.failedResources, 'left.internal');

        audits.length = 0;
        deleteAnswer = { status: 404, body: { message: 'not found' } };
        const gone = await h.call('admin', 'DELETE', '/api/reverse-proxy-services/svc-d');
        assert.equal(gone.status, 200, gone.text);
        assert.equal(gone.json.alreadyGone, true);
        assert.equal(audits.filter(a => a.action === 'proxy.delete').length, 0);
    } finally {
        h.netbird.answers[SERVICES] = keep;
        for (const k of [`${SERVICES}/svc-d`, '/api/networks', '/api/networks/n-left/resources/r-left']) delete h.netbird.answers[k];
    }
});

test('domains: a failed read is an error, a confirmed list keeps its array shape', async () => {
    h.netbird.answers['/api/reverse-proxies/domains'] = () => ({ status: 500, body: { message: 'boom' } });
    const failed = await h.call('admin', 'GET', '/api/reverse-proxy-domains');
    assert.equal(failed.status, 502, failed.text);
    assert.equal(failed.json.error, "Couldn't read the domains from NetBird. Try again.");
    h.netbird.answers['/api/reverse-proxies/domains'] = [{ id: 'd1', domain: 'proxy.example.com', type: 'free', target_cluster: 'c1' }];
    const ok = await h.call('admin', 'GET', '/api/reverse-proxy-domains');
    assert.equal(ok.status, 200, ok.text);
    assert.deepEqual(ok.json.map(d => d.domain), ['proxy.example.com']);
});

test('target options say which lists were loaded', async () => {
    h.netbird.answers['/api/networks/resources'] = () => ({ status: 503, body: {} });
    const failed = await h.call('admin', 'GET', '/api/reverse-proxy-target-options');
    assert.equal(failed.status, 200, failed.text);
    assert.deepEqual({ peersLoaded: failed.json.peersLoaded, resourcesLoaded: failed.json.resourcesLoaded, resources: failed.json.resources }, { peersLoaded: true, resourcesLoaded: false, resources: [] });
    h.netbird.answers['/api/networks/resources'] = [{ id: 'r1', name: 'App', address: 'app.internal', type: 'DOMAIN' }];
    h.netbird.answers['/api/networks'] = [{ id: 'n1', name: 'Office', resources: ['r1'] }];
    const ok = await h.call('admin', 'GET', '/api/reverse-proxy-target-options');
    assert.equal(ok.json.resourcesLoaded, true);
    assert.deepEqual(ok.json.resources, [{ id: 'r1', name: 'App', address: 'app.internal', type: 'domain', network: 'Office' }]);
});

test('target options carry only the id and name of each group, and say when the groups were not read', async () => {
    h.netbird.answers['/api/groups'] = [
        { id: 'g1', name: 'Engineering', peers_count: 4, resources_count: 2, peers: [{ id: 'p1', name: 'laptop' }], issued: 'api' },
        { id: 'g2', name: '', peers_count: 0 },
        null,
    ];
    const ok = await h.call('admin', 'GET', '/api/reverse-proxy-target-options');
    assert.equal(ok.status, 200, ok.text);
    assert.equal(ok.json.groupsLoaded, true);
    assert.deepEqual(ok.json.groups, [{ id: 'g1', name: 'Engineering' }, { id: 'g2', name: 'g2' }]);
    for (const g of ok.json.groups) assert.deepEqual(Object.keys(g).sort(), ['id', 'name']);

    h.netbird.answers['/api/groups'] = () => ({ status: 503, body: { message: 'unavailable' } });
    const failed = await h.call('admin', 'GET', '/api/reverse-proxy-target-options');
    assert.equal(failed.status, 200, failed.text);
    assert.deepEqual({ groups: failed.json.groups, groupsLoaded: failed.json.groupsLoaded }, { groups: [], groupsLoaded: false });
    delete h.netbird.answers['/api/groups'];
});

test('disable: a resource left enabled is answered and audited', async () => {
    const stored = { id: 'svc-t', domain: 't.example.com', mode: 'http', enabled: true, proxy_cluster: 'c1', targets: [{ target_type: 'domain', target_id: 'r-on', port: 80, protocol: 'http', enabled: true }], auth: {} };
    const keep = h.netbird.answers[SERVICES];
    h.netbird.answers[SERVICES] = [stored];
    h.netbird.answers[`${SERVICES}/svc-t`] = (method) => (method === 'GET' ? { status: 200, body: stored } : { status: 200, body: stored });
    h.netbird.answers['/api/networks'] = [{ id: 'n-on', name: 'On', resources: ['r-on'] }];
    h.netbird.answers['/api/networks/n-on/resources/r-on'] = (method) => (method === 'GET'
        ? { status: 200, body: { id: 'r-on', name: 'on.internal', address: 'on.internal', enabled: true, groups: [] } }
        : { status: 403, body: { message: 'in use' } });
    try {
        audits.length = 0;
        const r = await h.call('admin', 'PUT', '/api/reverse-proxy-services/svc-t', { domain: 't.example.com', enabled: false });
        assert.equal(r.status, 200, r.text);
        assert.deepEqual({ synced: r.json.syncedResources, failed: r.json.failedResources }, { synced: [], failed: ['on.internal'] });
        const entry = audits.find(a => a.action === 'proxy.update');
        assert.ok(entry, 'the update is audited');
        assert.equal(entry.meta.failedResources, 'on.internal');
    } finally {
        h.netbird.answers[SERVICES] = keep;
        for (const k of [`${SERVICES}/svc-t`, '/api/networks', '/api/networks/n-on/resources/r-on']) delete h.netbird.answers[k];
    }
});

test('a refusal masks the stored custom header values and other secret-like values the saved service carries', async () => {
    const optionHeader = crypto.randomBytes(16).toString('hex');
    const targetHeader = crypto.randomBytes(16).toString('hex');
    const token = crypto.randomBytes(16).toString('hex');
    const stored = {
        id: 'svc-h', domain: 'h.example.com', mode: 'http', enabled: true, proxy_cluster: 'c1', auth: {}, session_token: token,
        targets: [
            { target_type: 'peer', target_id: 'p1', port: 80, protocol: 'http', enabled: true, options: { custom_headers: { Authorization: optionHeader } } },
            { target_type: 'peer', target_id: 'p2', port: 81, protocol: 'http', enabled: true, custom_headers: { 'X-Upstream-Key': targetHeader } },
        ],
    };
    const echo = { message: `bad headers: ${optionHeader} ${targetHeader} ${token} Authorization` };
    h.netbird.answers[`${SERVICES}/svc-h`] = (method) => (method === 'GET' ? { status: 200, body: stored } : { status: 422, body: echo });
    const out = captureConsole();
    let update;
    try {
        update = await h.call('admin', 'PUT', '/api/reverse-proxy-services/svc-h', { name: 'renamed' });
    } finally {
        out.restore();
        delete h.netbird.answers[`${SERVICES}/svc-h`];
    }
    assert.deepEqual([update.status, update.json], [502, { error: "Couldn't save the service in NetBird. NetBird says: bad headers: *** *** *** Authorization", nbStatus: 422 }]);
    const seen = [update.text, ...out.lines].join('\n');
    for (const secret of [optionHeader, targetHeader, token]) assert.ok(!seen.includes(secret), seen);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

{ const core = require('../lib/core'); core.pool.query = async () => ({ rows: [] }); }
const nb = require('../lib/netbird');
const clone = (v) => JSON.parse(JSON.stringify(v));
let stored = null, sent = [];
nb.netbirdReq = async (method, path, body) => {
    if (method === 'GET' && path === '/api/reverse-proxies/services') return { status: 200, body: [clone(stored)] };
    if (method === 'GET' && path === '/api/networks') return { status: 200, body: [] };
    if (method === 'GET') return path === `/api/reverse-proxies/services/${stored.id}` ? { status: 200, body: clone(stored) } : { status: 404, body: {} };
    sent.push({ method, path, body: clone(body) });
    return { status: 200, body: {} };
};
nb.netbirdPost = async (path, body) => { sent.push({ method: 'POST', path, body: clone(body) }); return { status: 200, body: { id: 'svc-new' } }; };
nb.bustReverseProxyCache = () => { };
const { updateProxyService, createProxyService } = require('../db');

const put = () => sent.find(s => s.method === 'PUT').body;
const store = (service) => { stored = clone(service); sent = []; };
const base = (extra = {}) => ({
    id: 's1', name: 'app', domain: 'app.example.com', enabled: true, mode: 'http', proxy_cluster: 'c1',
    private: true, access_groups: ['g-net'],
    auth: {
        bearer_auth: { enabled: true, distribution_groups: ['g-sso'] },
        password_auth: { enabled: true, password: crypto.randomBytes(8).toString('hex') },
        header_auths: [{ enabled: true, header: 'X-Key', value: crypto.randomBytes(8).toString('hex') }],
    },
    access_restrictions: { allowed_cidrs: ['10.0.0.0/8'], crowdsec_mode: 'observe' },
    targets: [{ target_type: 'peer', target_id: 'p1', port: 80, protocol: 'http', enabled: true, options: { request_timeout: '30s' } }],
    ...extra,
});
const subnet = (extra = {}) => ({ target_type: 'subnet', target_id: 'res-net', host: '10.1.0.5', port: 8080, protocol: 'http', enabled: true, ...extra });
const peerDirect = (extra = {}) => ({ target_type: 'peer', target_id: 'p1', host: '127.0.0.1', port: 3000, protocol: 'http', enabled: true, options: { direct_upstream: true }, ...extra });
const edited = (t, extra = {}) => ({ type: t.target_type, target_type: t.target_type, id: t.target_id, host: t.host, port: t.port, protocol: t.protocol, path: t.path, enabled: true, direct: !!(t.options && t.options.direct_upstream), ...extra });

test('a rename sends no other section, and NetBird gets every stored value back', async () => {
    const service = base();
    store(service);
    await updateProxyService('s1', { name: 'renamed' });
    assert.deepEqual(put(), { ...service, name: 'renamed' });
});

test('an auth edit without SSO keeps the stored SSO, and SSO without groups keeps its groups', async () => {
    store(base());
    await updateProxyService('s1', { auth: { pin: { enabled: false } } });
    assert.deepEqual(put().auth.bearer_auth, { enabled: true, distribution_groups: ['g-sso'] });
    store(base());
    await updateProxyService('s1', { auth: { sso: { enabled: true } } });
    assert.deepEqual(put().auth.bearer_auth, { enabled: true, distribution_groups: ['g-sso'] });
    store(base());
    await updateProxyService('s1', { auth: { sso: { enabled: true, groups: [] } } });
    assert.deepEqual(put().auth.bearer_auth.distribution_groups, [], 'groups that are sent still replace the stored ones');
});

test('omitted access groups, NetBird-Only and access rules keep their stored values', async () => {
    store(base());
    await updateProxyService('s1', { access: { crowdsec: 'enforce' } });
    assert.equal(put().private, true);
    assert.deepEqual(put().access_groups, ['g-net']);
    assert.deepEqual(put().access_restrictions, { allowed_cidrs: ['10.0.0.0/8'], crowdsec_mode: 'enforce' });
});

test('a blank header value reuses the stored value of the header with that name', async () => {
    const service = base();
    service.auth.header_auths.push({ enabled: true, header: 'Authorization', value: crypto.randomBytes(8).toString('hex') });
    store(service);
    await updateProxyService('s1', { auth: { headers: [{ header: 'Authorization', value: '' }, { header: 'X-Key', value: '' }] } });
    assert.deepEqual(put().auth.header_auths.map(h => [h.header, h.value]), [
        ['Authorization', service.auth.header_auths[1].value],
        ['X-Key', service.auth.header_auths[0].value],
    ]);
});

test('an L4 edit without targets leaves the stored targets untouched', async () => {
    const l4 = base({ mode: 'tcp', listen_port: 5432, targets: [{ target_type: 'host', target_id: 'h1', host: '10.0.0.9', port: 5432, protocol: 'tcp', enabled: true, proxy_protocol: true, options: { session_idle_timeout: '5m' } }] });
    store(l4);
    await updateProxyService('s1', { name: 'db', enabled: false });
    assert.deepEqual(put().targets, l4.targets);
});

test('a subnet target keeps its stored host when the full list is sent, also after a Location change', async () => {
    for (const path of [undefined, '/api']) {
        store(base({ targets: [subnet()] }));
        await updateProxyService('s1', { targets: [edited(subnet(), { path })] });
        assert.equal(put().targets[0].host, '10.1.0.5', `path ${path}`);
        assert.equal(put().targets[0].target_type, 'subnet');
    }
});

test('custom headers stay with their subnet host when another target takes over its Location', async () => {
    const secretHeader = { 'X-Upstream-Key': crypto.randomBytes(8).toString('hex') };
    store(base({ targets: [subnet({ path: '/a', options: { custom_headers: secretHeader } }), subnet({ host: '10.1.0.6', path: '/b' })] }));
    await updateProxyService('s1', { targets: [edited(subnet({ host: '10.1.0.6', path: '/b' }), { path: '/a' })] });
    const [t] = put().targets;
    assert.equal(t.host, '10.1.0.6');
    assert.equal(t.path, '/a');
    assert.equal((t.options || {}).custom_headers, undefined);
});

test('custom headers stay on their subnet target when it is saved unchanged', async () => {
    const secretHeader = { 'X-Upstream-Key': crypto.randomBytes(8).toString('hex') };
    store(base({ targets: [subnet({ path: '/a', options: { custom_headers: secretHeader } })] }));
    await updateProxyService('s1', { targets: [edited(subnet({ path: '/a' }))] });
    assert.deepEqual(put().targets[0].options.custom_headers, secretHeader);
});

test('a peer with Direct Upstream keeps its type, host and direct_upstream', async () => {
    store(base({ targets: [peerDirect()] }));
    await updateProxyService('s1', { targets: [edited(peerDirect())] });
    const [t] = put().targets;
    assert.equal(t.target_type, 'peer');
    assert.equal(t.host, '127.0.0.1');
    assert.equal(t.options.direct_upstream, true);
});

test('the target holding host and Direct Upstream keeps them while another target is edited', async () => {
    const other = { target_type: 'peer', target_id: 'p2', port: 80, protocol: 'http', enabled: true, path: '/web' };
    store(base({ targets: [peerDirect(), subnet({ path: '/net' }), other] }));
    await updateProxyService('s1', { targets: [edited(peerDirect()), edited(subnet({ path: '/net' })), edited(other, { port: 81 })] });
    const [direct, sub, web] = put().targets;
    assert.deepEqual([direct.host, direct.options.direct_upstream], ['127.0.0.1', true]);
    assert.equal(sub.host, '10.1.0.5');
    assert.equal(web.port, 81);
});

test('a re-picked target, or a host and Direct Upstream the stored service does not hold, carries neither', async () => {
    store(base({ targets: [peerDirect(), subnet()] }));
    await updateProxyService('s1', { targets: [edited(peerDirect(), { id: 'p9' }), edited(subnet(), { id: 'res-other' })] });
    for (const t of put().targets) {
        assert.equal(t.host, undefined);
        assert.equal(t.options && t.options.direct_upstream, undefined);
    }
    store(base({ targets: [subnet(), { target_type: 'peer', target_id: 'p1', port: 80, protocol: 'http', enabled: true }] }));
    await updateProxyService('s1', { targets: [edited(subnet(), { host: '10.1.0.99' }), { type: 'peer', target_type: 'peer', id: 'p1', port: 80, protocol: 'http', host: '127.0.0.1', direct: true }] });
    const [sub, peer] = put().targets;
    assert.equal(sub.host, undefined);
    assert.equal(peer.host, undefined);
    assert.equal(peer.options && peer.options.direct_upstream, undefined);
});

test('a create never sends a host or Direct Upstream for a non-cluster target', async () => {
    sent = [];
    await createProxyService({ domain: 'svc.example.com', cluster: 'c1', targets: [edited(subnet()), edited(peerDirect())] });
    for (const t of sent.find(s => s.method === 'POST').body.targets) {
        assert.equal(t.host, undefined);
        assert.equal(t.options && t.options.direct_upstream, undefined);
    }
});

test('ambiguous twins are still refused with the host fields sent', async () => {
    store(base({ targets: [subnet({ options: { request_timeout: '1s' } }), subnet({ options: { request_timeout: '9s' } })] }));
    await assert.rejects(updateProxyService('s1', { targets: [edited(subnet())] }), (e) => e.status === 409);
    assert.deepEqual(sent, []);
});

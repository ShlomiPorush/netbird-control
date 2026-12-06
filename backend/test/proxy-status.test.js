const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const crypto = require('crypto');

const nb = require('../lib/netbird');

const TENANT_TOKEN = crypto.randomBytes(16).toString('hex');
const CLUSTERS = '/api/reverse-proxies/clusters';
const SERVICES = '/api/reverse-proxies/services';
const st = { answers: {}, reads: [] };
const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const account = req.headers.authorization === `Token ${TENANT_TOKEN}` ? 't1' : 'main';
    if (url.pathname === '/api/accounts') {
        res.setHeader('content-type', 'application/json');
        return res.end(JSON.stringify([{ id: account }]));
    }
    st.reads.push(`${account} ${url.pathname}`);
    const answer = (st.answers[account] || {})[url.pathname] || { status: 200, raw: '[]' };
    if (answer.drop) return req.socket.destroy();
    res.statusCode = answer.status;
    res.setHeader('content-type', 'application/json');
    res.end(answer.raw);
});
const proxyReads = () => st.reads.filter((r) => r.includes('/reverse-proxies/'));
const json = (status, body) => ({ status, raw: JSON.stringify(body) });
const service = { id: 'svc-1', name: 'App', domain: 'app.example.com', proxy_cluster: 'eu.proxy', targets: [] };
const cluster = { id: 'c1', address: 'eu.proxy', type: 'account', online: true, connected_proxies: 2, supports_crowdsec: true };
const answer = (main, t1 = {}) => {
    let clock = 0;
    nb._setNetbirdTimingForTests({ sleep: async (ms) => { clock += ms; }, now: () => clock });
    st.answers = { main, t1 };
    st.reads = [];
    nb.bustReverseProxyCache();
    return nb.runWithTenant('t1', async () => nb.bustReverseProxyCache());
};

test.before(async () => {
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    nb._nbApi.url = `http://127.0.0.1:${server.address().port}`;
    nb._nbApi.token = crypto.randomBytes(16).toString('hex');
    nb.setTenantTokenInMemory(['t1'], TENANT_TOKEN);
});
test.after(async () => {
    nb._nbApi.url = ''; nb._nbApi.token = '';
    nb.setTenantTokenInMemory(['t1'], null);
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
});

test('a NetBird 5xx, 429, 401, dropped connection or unreadable body is a read error, never "not available"', async () => {
    for (const failed of [json(503, { message: 'unavailable' }), json(429, { message: 'too many requests' }), json(401, { message: 'unauthorized' }), { drop: true }, { status: 200, raw: '{"oops":true}' }]) {
        await answer({ [CLUSTERS]: json(200, [cluster]), [SERVICES]: failed });
        const status = await nb.getReverseProxyStatus();
        assert.deepEqual({ available: status.available, readError: status.readError, clusters: status.clusters, services: status.services },
            { available: true, readError: true, clusters: [], services: [] }, JSON.stringify(failed));
    }
});

test('when only the clusters read fails, the confirmed services list is kept', async () => {
    for (const failed of [json(500, { message: 'boom' }), { drop: true }, json(403, { message: 'forbidden' }), { status: 200, raw: '{"oops":true}' }]) {
        await answer({ [CLUSTERS]: failed, [SERVICES]: json(200, [service]) });
        const status = await nb.getReverseProxyStatus();
        assert.equal(status.available, true);
        assert.equal(status.readError, true);
        assert.deepEqual(status.clusters, []);
        assert.deepEqual(status.services.map((s) => s.id), ['svc-1']);
    }
});

test('a 404 or a JSON null on the clusters read is a confirmed "not available"', async () => {
    for (const unsupported of [json(404, { message: 'not found' }), { status: 200, raw: 'null' }]) {
        await answer({ [CLUSTERS]: unsupported, [SERVICES]: json(404, { message: 'not found' }) });
        assert.deepEqual(await nb.getReverseProxyStatus(), { available: false, clusters: [], services: [] }, JSON.stringify(unsupported));
    }
});

test('a services answer of JSON null is a confirmed empty list', async () => {
    await answer({ [CLUSTERS]: json(200, [cluster]), [SERVICES]: { status: 200, raw: 'null' } });
    const status = await nb.getReverseProxyStatus();
    assert.equal(status.available, true);
    assert.equal('readError' in status, false);
    assert.deepEqual(status.services, []);
    assert.deepEqual(status.clusters.map((c) => [c.address, c.services, c.connectedProxies]), [['eu.proxy', 0, 2]]);
    assert.deepEqual(status.clusters.map((c) => [c.supportsCustomPorts, c.requireSubdomain, c.supportsCrowdsec, c.private]), [[false, false, true, false]]);
});

test('a read error is cached for 15 seconds and a confirmed answer for 60', async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
    await answer({ [CLUSTERS]: json(200, [cluster]), [SERVICES]: json(502, {}) });
    assert.equal((await nb.getReverseProxyStatus()).readError, true);
    st.answers.main[SERVICES] = json(200, [service]);
    t.mock.timers.tick(14_000);
    assert.equal((await nb.getReverseProxyStatus()).readError, true, 'still cached at 14 s');
    assert.equal(proxyReads().length, 2);
    t.mock.timers.tick(2_000);
    const fresh = await nb.getReverseProxyStatus();
    assert.equal(fresh.readError, undefined, 'read again after 15 s');
    assert.deepEqual(fresh.services.map((s) => s.id), ['svc-1']);
    st.answers.main[SERVICES] = json(502, {});
    t.mock.timers.tick(59_000);
    assert.equal((await nb.getReverseProxyStatus()).readError, undefined, 'a confirmed answer stays for 60 s');
    assert.equal(proxyReads().length, 4);
    t.mock.timers.tick(2_000);
    assert.equal((await nb.getReverseProxyStatus()).readError, true);
});

test('a cache bust, as the page Refresh does, reads again inside the 15 seconds', async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: 2_000_000 });
    await answer({ [CLUSTERS]: json(200, [cluster]), [SERVICES]: json(502, {}) });
    assert.equal((await nb.getReverseProxyStatus()).readError, true);
    st.answers.main[SERVICES] = json(200, [service]);
    t.mock.timers.tick(1_000);
    nb.bustReverseProxyCache();
    const fresh = await nb.getReverseProxyStatus();
    assert.equal(fresh.readError, undefined);
    assert.deepEqual(fresh.services.map((s) => s.id), ['svc-1']);
});

test('a tenant reads and caches in its own slot', async () => {
    await answer(
        { [CLUSTERS]: json(200, [cluster]), [SERVICES]: json(200, [service]) },
        { [CLUSTERS]: json(503, {}), [SERVICES]: json(200, [{ ...service, id: 'tenant-svc' }]) },
    );
    const main = await nb.getReverseProxyStatus();
    const tenant = await nb.runWithTenant('t1', () => nb.getReverseProxyStatus());
    assert.equal(main.readError, undefined);
    assert.deepEqual(main.services.map((s) => s.id), ['svc-1']);
    assert.equal(tenant.readError, true);
    assert.deepEqual(tenant.services.map((s) => s.id), ['tenant-svc']);
    assert.deepEqual(proxyReads().filter((r) => r.startsWith('t1 ')).sort(), [`t1 ${CLUSTERS}`, `t1 ${SERVICES}`]);
});

test('IP rules show a single IPv4 or IPv6 address as an IP, and an IPv6 /32 range as a CIDR', async () => {
    const access_restrictions = { allowed_cidrs: ['10.0.0.1/32', '2001:db8::1/128', '2001:db8::/32', '10.0.0.0/8'] };
    await answer({ [CLUSTERS]: json(200, [cluster]), [SERVICES]: json(200, [{ ...service, access_restrictions }]) });
    const [svc] = (await nb.getReverseProxyStatus()).services;
    assert.deepEqual(svc.aclRules.map((r) => [r.label, r.value]), [
        ['Allowed IPs', '10.0.0.1, 2001:db8::1'],
        ['Allowed CIDRs', '2001:db8::/32, 10.0.0.0/8'],
    ]);
});

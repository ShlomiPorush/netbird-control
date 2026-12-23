const test = require('node:test');
const assert = require('node:assert/strict');

const nb = require('../lib/netbird');
const clone = (v) => JSON.parse(JSON.stringify(v));
let state, calls, answers, busts;
const reset = (s = {}) => {
    calls = [];
    answers = {};
    busts = 0;
    state = {
        services: [],
        networks: [{ id: 'netA', resources: ['resA'] }, { id: 'netB', resources: ['resB'] }],
        resources: {
            resA: { id: 'resA', name: 'a.internal', address: 'a.internal', enabled: true, groups: [] },
            resB: { id: 'resB', name: 'b.internal', address: 'b.internal', enabled: true, groups: [] },
        },
        ...s,
    };
};
const found = (body) => (body === null || body === undefined ? { status: 404, body: { message: 'not found' } } : { status: 200, body: clone(body) });
const read = (path) => {
    let m;
    if (path === '/api/reverse-proxies/services') return found(state.services);
    if ((m = path.match(/^\/api\/reverse-proxies\/services\/(.+)$/))) return found(state.services.find(s => s.id === m[1]));
    if (path === '/api/networks') return found(state.networks);
    if (path === '/api/networks/resources') return found(Object.values(state.resources));
    if ((m = path.match(/^\/api\/networks\/[^/]+\/resources\/(.+)$/))) return found(state.resources[m[1]]);
    if ((m = path.match(/^\/api\/networks\/([^/]+)\/resources$/))) return found((state.networks.find(n => n.id === m[1]) || { resources: [] }).resources.map(id => state.resources[id]));
    if (path === '/api/policies' || path === '/api/groups' || /\/routers$/.test(path)) return found([]);
    return found(null);
};
const answerFor = (method, path) => answers[`${method} ${path}`] || answers[`${method} *`];
let nextId = 0;
nb.netbirdGet = async (path) => { calls.push(`GET ${path}`); const r = answerFor('GET', path) || read(path); return r.status === 200 ? r.body : null; };
nb.netbirdReq = async (method, path, body) => {
    calls.push(`${method} ${path}`);
    const given = answerFor(method, path);
    if (given) return clone(given);
    return method === 'GET' ? read(path) : { status: 200, body: {} };
};
nb.netbirdPost = async (path, body) => {
    calls.push(`POST ${path}`);
    const given = answerFor('POST', path);
    if (given) return clone(given);
    const id = `new${++nextId}`;
    const m = path.match(/^\/api\/networks\/([^/]+)\/resources$/);
    const net = m && state.networks.find(n => n.id === m[1]);
    if (net) { net.resources.push(id); state.resources[id] = { id, name: body.name, address: body.address, enabled: true, groups: [] }; }
    return { status: 200, body: { id, type: 'domain' } };
};
nb.bustNbCaches = () => { };
nb.netbirdApiConfigured = () => true;
nb.bustReverseProxyCache = () => { busts++; };
nb.getUsageData = async () => ({ networks: clone(state.networks), resources: Object.values(clone(state.resources)) });
const core = require('../lib/core');
core.pool.query = async () => ({ rows: [] });
const { createProxyService, updateProxyService, deleteProxyService, exposeDockerService } = require('../db');

const editAll = { canEditNetwork: async () => true };
const NO_ANSWER = "NetBird didn't answer, so nothing was changed. Try again.";
const UNCONFIRMED = "NetBird didn't confirm the change. Check the service before you try again.";
const UNCONFIRMED_CREATE = "NetBird didn't confirm the service was created. Check the services list before you try again.";
const writes = () => calls.filter(c => !c.startsWith('GET '));
const resourceWrites = () => writes().filter(c => c.includes('/api/networks/'));
const svcWith = (id, resIds, extra = {}) => ({
    id, domain: `${id}.example.com`, enabled: true, mode: 'http', proxy_cluster: 'c1',
    targets: resIds.map(r => ({ target_type: 'domain', target_id: r, port: 80, protocol: 'http', enabled: true })),
    ...extra,
});
const containerTarget = { type: 'container', networkId: 'netA', containerDomain: 'x.internal', port: 81 };
const keptTarget = { type: 'domain', target_type: 'domain', id: 'resA', port: 80, protocol: 'http', enabled: true };
const message = (text) => (e) => e.message === text;
const FAILS = { timeout: { status: 0, error: 'timeout' }, unavailable: { status: 503, body: {} }, limited: { status: 429, body: { message: 'too many requests' } } };

test('disable and delete refuse before any write when the services list is not a confirmed read', async () => {
    for (const failed of [FAILS.timeout, FAILS.unavailable, FAILS.limited, { status: 200, body: { oops: true } }]) {
        reset({ services: [svcWith('s1', ['resA'])] });
        answers['GET /api/reverse-proxies/services'] = failed;
        await assert.rejects(updateProxyService('s1', { enabled: false }, editAll), message(NO_ANSWER));
        await assert.rejects(deleteProxyService('s1', editAll), message(NO_ANSWER));
        assert.deepEqual(writes(), []);
    }
});

test('a failed networks or resource read refuses the cascade instead of skipping the resource', async () => {
    reset({ services: [svcWith('s1', ['resA'])] });
    answers['GET /api/networks'] = FAILS.unavailable;
    await assert.rejects(updateProxyService('s1', { enabled: false }, editAll), message(NO_ANSWER));
    reset({ services: [svcWith('s1', ['resA'], { enabled: false })] });
    state.resources.resA.enabled = false;
    answers['GET /api/networks/netA/resources/resA'] = FAILS.timeout;
    await assert.rejects(updateProxyService('s1', { enabled: true }, editAll), message(NO_ANSWER));
    assert.deepEqual(writes(), []);
});

test('enable does not need the services list, only the service and its resources', async () => {
    reset({ services: [svcWith('s1', ['resA'], { enabled: false })] });
    state.resources.resA.enabled = false;
    answers['GET /api/reverse-proxies/services'] = FAILS.unavailable;
    const out = await updateProxyService('s1', { enabled: true }, editAll);
    assert.deepEqual(out.syncedResources, ['a.internal']);
    assert.ok(!calls.includes('GET /api/reverse-proxies/services'));
});

test('a confirmed 404 on the service read ends the delete as already gone, any other failure refuses', async () => {
    reset();
    const gone = await deleteProxyService('s1', editAll);
    assert.equal(gone.alreadyGone, true);
    assert.deepEqual(gone.cleanedResources, []);
    assert.deepEqual(writes(), []);
    reset({ services: [svcWith('s1', ['resA'])] });
    answers['GET /api/reverse-proxies/services/s1'] = FAILS.unavailable;
    await assert.rejects(deleteProxyService('s1', editAll), message(NO_ANSWER));
    assert.deepEqual(writes(), []);
});

test('a service write whose answer is lost touches no resource and says NetBird did not confirm it', async () => {
    for (const lost of [FAILS.timeout, FAILS.unavailable, { ...FAILS.limited, answerLost: true }]) {
        reset({ services: [svcWith('s1', ['resA'])] });
        answers['DELETE /api/reverse-proxies/services/s1'] = lost;
        await assert.rejects(deleteProxyService('s1', editAll), (e) => e.message === UNCONFIRMED && e.unclear === true);
        assert.deepEqual(resourceWrites(), []);
        assert.equal(busts, 1, 'the status cache is dropped so the next read shows what NetBird has');
        reset({ services: [svcWith('s1', ['resA'])] });
        answers['PUT /api/reverse-proxies/services/s1'] = lost;
        await assert.rejects(updateProxyService('s1', { enabled: false }, editAll), message(UNCONFIRMED));
        assert.deepEqual(resourceWrites(), []);
    }
});

test('a definite refusal of the service write names the action, carries the status and touches no resource', async () => {
    reset({ services: [svcWith('s1', ['resA'])] });
    answers['DELETE /api/reverse-proxies/services/s1'] = { status: 403, body: { message: 'forbidden' } };
    await assert.rejects(deleteProxyService('s1', editAll), (e) => e.message === "Couldn't delete the service in NetBird. NetBird says: forbidden" && e.nbStatus === 403 && !e.unclear);
    assert.deepEqual(resourceWrites(), []);
});

test('an update that adds a Docker target rolls the new resource back only on a definite failure', async () => {
    const cases = [
        [{ status: 422, body: { message: 'invalid' } }, true],
        [FAILS.limited, true],
        [FAILS.timeout, false],
        [FAILS.unavailable, false],
        [{ ...FAILS.limited, answerLost: true }, false],
    ];
    for (const [answer, rolledBack] of cases) {
        reset({ services: [svcWith('s1', ['resA'])] });
        answers['PUT /api/reverse-proxies/services/s1'] = answer;
        await assert.rejects(updateProxyService('s1', { targets: [keptTarget, containerTarget] }, editAll), (e) => e.unclear === !rolledBack);
        const deleted = writes().some(c => /^DELETE \/api\/networks\/netA\/resources\/new/.test(c));
        assert.equal(deleted, rolledBack, JSON.stringify(answer));
    }
});

test('a create rolls its Docker resource back only on a definite failure, and a 2xx without an id is unclear', async () => {
    const cases = [
        [{ status: 400, body: { message: 'invalid' } }, true, "Couldn't create the service in NetBird. NetBird says: invalid"],
        [FAILS.limited, true, "Couldn't create the service in NetBird. NetBird says: too many requests"],
        [FAILS.unavailable, false, UNCONFIRMED_CREATE],
        [FAILS.timeout, false, UNCONFIRMED_CREATE],
        [{ status: 200, body: {} }, false, UNCONFIRMED_CREATE],
    ];
    for (const [answer, rolledBack, text] of cases) {
        reset();
        answers['POST /api/reverse-proxies/services'] = answer;
        await assert.rejects(createProxyService({ domain: 'svc.example.com', cluster: 'c1', targets: [containerTarget] }, editAll), message(text));
        assert.equal(writes().some(c => /^DELETE \/api\/networks\/netA\/resources\/new/.test(c)), rolledBack, JSON.stringify(answer));
    }
});

test('disabling with a new Docker target reads everything before the first write', async () => {
    reset({ services: [svcWith('s1', ['resA'])] });
    const out = await updateProxyService('s1', { enabled: false, targets: [keptTarget, containerTarget] }, editAll);
    const firstWrite = calls.findIndex(c => !c.startsWith('GET '));
    const syncStart = calls.findIndex((c, i) => i > firstWrite && c.startsWith('PUT /api/reverse-proxies/services/'));
    assert.deepEqual(calls.slice(firstWrite, syncStart).filter(c => c.startsWith('GET ')), []);
    assert.deepEqual(out.syncedResources.sort(), ['a.internal', 'x.internal']);
});

test('expose rolls back its resource and routing peer on a definite failure only', async () => {
    const cfg = { networkId: 'netB', containerDomain: 'app.internal', routerPeerId: 'peer1', serviceDomain: 'app.example.com', cluster: 'c1', port: 80 };
    const rolledBack = () => [writes().some(c => /^DELETE \/api\/networks\/netB\/resources\//.test(c)), writes().some(c => /^DELETE \/api\/networks\/netB\/routers\//.test(c))];
    reset();
    answers['POST /api/reverse-proxies/services'] = { status: 400, body: { message: 'invalid' } };
    await assert.rejects(exposeDockerService(cfg, editAll));
    assert.deepEqual(rolledBack(), [true, true]);
    reset();
    answers['POST /api/reverse-proxies/services'] = FAILS.unavailable;
    await assert.rejects(exposeDockerService(cfg, editAll), message(UNCONFIRMED_CREATE));
    assert.deepEqual(rolledBack(), [false, false]);
    reset();
    answers['POST /api/networks/netB/resources'] = FAILS.unavailable;
    await assert.rejects(exposeDockerService(cfg, editAll), (e) => e.code === 'RESOURCE_UNCONFIRMED');
    assert.deepEqual(rolledBack(), [false, false]);
});

test('a 404 on the services list refuses disable and delete before any write, as a list NetBird did not confirm', async () => {
    reset({ services: [svcWith('s1', ['resA'])] });
    answers['GET /api/reverse-proxies/services'] = { status: 404, body: { message: 'not found' } };
    await assert.rejects(updateProxyService('s1', { enabled: false }, editAll), message(NO_ANSWER));
    await assert.rejects(deleteProxyService('s1', editAll), message(NO_ANSWER));
    assert.deepEqual(writes(), []);
});

test('delete reads each linked resource first: a failed read refuses before any write, a 404 skips that resource', async () => {
    for (const failed of [FAILS.timeout, FAILS.unavailable]) {
        reset({ services: [svcWith('s1', ['resA', 'resB'])] });
        answers['GET /api/networks/netB/resources/resB'] = failed;
        await assert.rejects(deleteProxyService('s1', editAll), message(NO_ANSWER));
        assert.deepEqual(writes(), []);
    }
    reset({ services: [svcWith('s1', ['resA', 'resB'])] });
    answers['GET /api/networks/netB/resources/resB'] = { status: 404, body: { message: 'not found' } };
    const out = await deleteProxyService('s1', editAll);
    assert.deepEqual(out.cleanedResources, ['a.internal']);
    assert.ok(!writes().includes('DELETE /api/networks/netB/resources/resB'));
});

test('a 404 on the service delete ends as already gone, without touching its resources', async () => {
    reset({ services: [svcWith('s1', ['resA'])] });
    answers['DELETE /api/reverse-proxies/services/s1'] = { status: 404, body: { message: 'not found' } };
    const out = await deleteProxyService('s1', editAll);
    assert.equal(out.alreadyGone, true);
    assert.deepEqual(out.cleanedResources, []);
    assert.deepEqual(resourceWrites(), []);
});

test('a resource whose delete fails after the service was deleted is reported, not swallowed', async () => {
    reset({ services: [svcWith('s1', ['resA', 'resB'])] });
    answers['DELETE /api/networks/netA/resources/resA'] = { status: 403, body: { message: 'in use' } };
    const out = await deleteProxyService('s1', editAll);
    assert.ok(writes().includes('DELETE /api/reverse-proxies/services/s1'));
    assert.deepEqual(out.cleanedResources, ['b.internal']);
    assert.deepEqual(out.failedResources, ['a.internal']);
});

test('an Enable or Disable sent again finishes the resources an earlier one left behind', async () => {
    reset({ services: [svcWith('s1', ['resA'])] });
    state.resources.resA.enabled = false;
    const enabled = await updateProxyService('s1', { enabled: true }, editAll);
    assert.deepEqual([enabled.syncedResources, enabled.failedResources], [['a.internal'], []]);
    assert.ok(resourceWrites().includes('PUT /api/networks/netA/resources/resA'), JSON.stringify(calls));
    reset({ services: [svcWith('s1', ['resA'], { enabled: false })] });
    const disabled = await updateProxyService('s1', { enabled: false }, editAll);
    assert.deepEqual([disabled.syncedResources, disabled.failedResources], [['a.internal'], []]);
    assert.ok(resourceWrites().includes('PUT /api/networks/netA/resources/resA'), JSON.stringify(calls));
});

test('an Enable sent again when every resource already matches writes no resource', async () => {
    reset({ services: [svcWith('s1', ['resA'])] });
    const out = await updateProxyService('s1', { enabled: true }, editAll);
    assert.deepEqual([out.syncedResources, out.failedResources], [[], []]);
    assert.deepEqual(resourceWrites(), []);
});

test('an edit without Enable or Disable leaves the resources alone', async () => {
    reset({ services: [svcWith('s1', ['resA'])] });
    state.resources.resA.enabled = false;
    const out = await updateProxyService('s1', { name: 'renamed' }, editAll);
    assert.deepEqual([out.syncedResources, out.failedResources], [[], []]);
    assert.deepEqual(resourceWrites(), []);
});

test('a resource that fails to follow a Disable is returned, not swallowed', async () => {
    reset({ services: [svcWith('s1', ['resA', 'resB'])] });
    answers['PUT /api/networks/netA/resources/resA'] = { status: 403, body: { message: 'in use' } };
    const out = await updateProxyService('s1', { enabled: false }, editAll);
    assert.ok(writes().includes('PUT /api/reverse-proxies/services/s1'));
    assert.deepEqual([out.syncedResources, out.failedResources], [['b.internal'], ['a.internal']]);
});

// Automation sync and dry run (lib/automations.js) against an in-memory ledger and network:
// a resource that is already disabled when an automation adopts it stays disabled, while
// resources the removal mode turned off are still re-enabled when they return to the source.
const { test } = require('node:test');
const assert = require('node:assert/strict');

const ledger = new Map();      // external_key -> automation_resources row
const resources = new Map();   // resource id -> NetBird network resource
const enableCalls = [];        // [resourceId, enabled] per setResourceEnabled call
let sourceText = '';
let failQuery = null;          // RegExp: the next matching query throws once
let removalMode = 'disable';
const pendingCreates = new Map();
let loseCreateAnswer = false;
let refuseCreate = null;
const readable = { status: 200, body: { id: 'net1' } };
let targetNetwork = readable;
let loseUpdateAnswer = false;
const unconfirmed = new Set();
let settings = {};
let sourceItems = null;
let alsoManagedElsewhere = [];
let otherNetworks = [];
let crossAllowed = [];

// Applies the automation_resources writes the engine issues; everything else is a no-op.
function ledgerQuery(sql, params) {
    const s = sql.replace(/\s+/g, ' ').trim();
    if (s.startsWith('SELECT * FROM automation_pending_creates')) return { rows: [...pendingCreates.values()] };
    if (s.startsWith('INSERT INTO automation_pending_creates')) {
        const [, , external_key, network_id, address, name] = params;
        pendingCreates.set(external_key, { external_key, network_id, address, name });
        return { rows: [], rowCount: 1 };
    }
    if (s.startsWith('DELETE FROM automation_pending_creates')) { pendingCreates.delete(params[2]); return { rows: [], rowCount: 1 }; }
    if (s.startsWith('SELECT r.resource_id, r.status')) return { rows: alsoManagedElsewhere.map(resource_id => ({ resource_id, status: 'active', profile_ids: [] })) };
    if (s.startsWith('SELECT 1 FROM coordination')) return { rows: [{}] };
    if (s.startsWith('UPDATE automations SET updates_approved=TRUE')) { settings.updates_approved = true; return { rows: [], rowCount: 1 }; }
    if (s.startsWith('SELECT * FROM automation_resources')) return { rows: [...ledger.values()].map(r => ({ ...r })) };
    if (s.startsWith('INSERT INTO automation_resources')) {
        const [, key, address, resource_id, network_id] = params;
        ledger.set(key, { automation_id: 1, external_key: key, address, resource_id, network_id, status: params[5] });
        return { rows: [], rowCount: 1 };
    }
    if (s.startsWith('UPDATE automation_resources SET external_key')) { ledger.set(params[3], { ...ledger.get(params[1]), external_key: params[3] }); ledger.delete(params[1]); return { rows: [], rowCount: 1 }; }
    if (s.startsWith('UPDATE automation_resources')) {
        const [, set, where] = s.match(/SET (.*) WHERE (.*)$/);
        const row = ledger.get(params[Number(where.match(/external_key=\$(\d+)/)[1]) - 1]);
        const onlyIf = where.match(/status='([^']+)'/);
        if (!row || (onlyIf && row.status !== onlyIf[1])) return { rows: [], rowCount: 0 };
        for (const part of set.split(',')) {
            const [col, val] = part.split('=').map(x => x.trim());
            if (val === 'NOW()') continue;
            row[col] = val.startsWith('$') ? params[Number(val.slice(1)) - 1] : val.replace(/'/g, '');
        }
        return { rows: [], rowCount: 1 };
    }
    if (s.startsWith('DELETE FROM automation_resources')) { ledger.delete(params[1]); return { rows: [], rowCount: 1 }; }
    return null;
}

const pool = {
    async query(sql, params = []) {
        if (failQuery && failQuery.test(sql + JSON.stringify(params))) { failQuery = null; throw new Error('database unavailable'); }
        if (/FROM automations WHERE id/.test(sql)) {
            return {
                rows: [{
                    id: 1, name: 'Source', endpoint_url: 'https://source.test/list', source_format: 'text',
                    network_id: 'net1', removal_mode: removalMode, profile_ids: [], name_prefix: '', max_close_percent: 100, updates_approved: true, ...settings,
                }],
            };
        }
        return ledgerQuery(sql, params) || { rows: [], rowCount: 0 };
    },
};

const stub = (rel, exports) => {
    const filename = require.resolve(rel);
    require.cache[filename] = { id: filename, filename, loaded: true, exports };
};
stub('../lib/core', { pool });
stub('../lib/http', { httpJson: async () => ({ status: 200, raw: sourceText, body: sourceItems }) });
stub('../lib/netbird', {
    netbirdApiConfigured: () => true,
    netbirdReq: async () => targetNetwork,
    bustNbCaches: () => { },
    currentTenantAccount: () => '',
});

const addressDns = require('../lib/address-dns');
let dnsAnswers = {};
addressDns.resolve4 = async (name) => {
    const answer = dnsAnswers[name];
    if (answer instanceof Error) throw answer;
    if (!answer) throw Object.assign(new Error('not found'), { code: 'ENOTFOUND' });
    return answer;
};
const createOptions = [];
let created = 0;
let profiles = [];
let refuseGroups = false;
const { initAutomations, runAutomation, dryRunAutomation, approveAutomation, getAutomationManaged } = require('../lib/automations');
initAutomations({
    listAccessProfiles: async () => profiles,
    removeResourceGroups: async () => false,
    addResourceGroups: async (networkId, id, wanted) => { if (refuseGroups) throw new Error('too many requests'); const r = resources.get(id); r.groups = [...r.groups, ...wanted]; return true; },
    setResourceEnabled: async (networkId, id, enabled) => {
        enableCalls.push([id, enabled]);
        resources.get(id).enabled = enabled;
    },
    updateResource: async (networkId, id, changes) => {
        if ('enabled' in changes) enableCalls.push([id, changes.enabled]);
        Object.assign(resources.get(id), changes);
        if (loseUpdateAnswer) { loseUpdateAnswer = false; throw new Error('socket hang up'); }
    },
    resourceGoneConfirmed: async (networkId, id) => !resources.has(id) && !unconfirmed.has(id),
    createClientResource: async (networkId, { name, address }, { beforeWrite, ...options } = {}) => {
        createOptions.push(options);
        if (refuseCreate) throw Object.assign(new Error('refused by the address check'), { code: refuseCreate });
        await beforeWrite();
        const id = `c${++created}`;
        resources.set(id, { id, name, address, enabled: true, groups: [] });
        if (loseCreateAnswer) { loseCreateAnswer = false; throw new Error('socket hang up'); }
        return { resource: { id } };
    },
    deleteResource: async (networkId, id) => { resources.delete(id); },
    recordAudit: async () => { },
    getDupAllowedNetworkIds: async () => [],
    getCrossAllowedNetworkIds: async () => crossAllowed,
    readResourceInventory: async () => [...[...resources.values()].map(r => ({ networkId: 'net1', ...r })), ...otherNetworks.map(r => ({ ...r }))],
});

function reset(list) {
    ledger.clear();
    resources.clear();
    enableCalls.length = 0;
    failQuery = null;
    removalMode = 'disable';
    pendingCreates.clear();
    loseCreateAnswer = false;
    refuseCreate = null;
    loseUpdateAnswer = false;
    unconfirmed.clear();
    targetNetwork = readable;
    profiles = [];
    refuseGroups = false;
    settings = {};
    sourceItems = null;
    alsoManagedElsewhere = [];
    otherNetworks = [];
    crossAllowed = [];
    dnsAnswers = {};
    createOptions.length = 0;
    for (const r of list) resources.set(r.id, { groups: [], ...r });
}

async function sync(text) {
    sourceText = text;
    const out = await runAutomation(1);
    assert.equal(out.status, 'ok', out.error);
    return out;
}

test('a resource that is disabled when adopted stays disabled on later syncs', async () => {
    reset([{ id: 'u1', name: 'legacy-db', address: '10.8.8.8', enabled: false }]);
    assert.equal((await sync('10.8.8.8 legacy-db')).adopted, 1);
    await sync('10.8.8.8 legacy-db');
    await sync('10.8.8.8 legacy-db');
    assert.equal(resources.get('u1').enabled, false);
    assert.deepEqual(enableCalls, []);
});

test('the same holds when the source writes the address in an equivalent form', async () => {
    reset([{ id: 'u2', name: 'host', address: '10.8.8.9/32', enabled: false }]);
    assert.equal((await sync('10.8.8.9')).adopted, 1);
    await sync('10.8.8.9');
    assert.equal(resources.get('u2').enabled, false);
    assert.deepEqual(enableCalls, []);
});

test('the dry run plans no re-enable for an adopted disabled resource', async () => {
    reset([{ id: 'u1', name: 'legacy-db', address: '10.8.8.8', enabled: false }]);
    await sync('10.8.8.8 legacy-db');
    const plan = await dryRunAutomation(1);
    assert.equal(plan.summary['re-enable'], undefined);
    assert.equal(plan.summary.unchanged, 1);
});

test('the managed list reports an adopted disabled resource as disabled', async () => {
    reset([{ id: 'u1', name: 'legacy-db', address: '10.8.8.8', enabled: false }]);
    await sync('10.8.8.8 legacy-db');
    const { resources: rows } = await getAutomationManaged(1);
    assert.equal(rows[0].status, 'disabled');
});

test('a resource the removal mode disabled is re-enabled when it returns to the source', async () => {
    reset([]);
    await sync('10.7.7.7 web\n10.7.7.8 keep');
    const id = ledger.get('10.7.7.7').resource_id;
    assert.equal((await sync('10.7.7.8 keep')).disabled, 1);
    assert.equal(resources.get(id).enabled, false);
    assert.equal((await dryRunAutomation(1)).summary['re-enable'], undefined);
    sourceText = '10.7.7.7 web\n10.7.7.8 keep';
    assert.equal((await dryRunAutomation(1)).summary['re-enable'], 1);
    assert.equal((await sync('10.7.7.7 web\n10.7.7.8 keep')).updated, 1);
    assert.equal(resources.get(id).enabled, true);
    assert.equal(ledger.get('10.7.7.7').status, 'active');
});

test('an adopted disabled resource that leaves and returns to the source stays disabled', async () => {
    reset([{ id: 'u1', name: 'legacy-db', address: '10.8.8.8', enabled: false }]);
    await sync('10.8.8.8 legacy-db\n10.7.7.8 keep');
    const gone = await sync('10.7.7.8 keep');
    assert.equal(gone.disabled, 0);
    assert.equal((await dryRunAutomation(1)).summary.disable, undefined);
    await sync('10.8.8.8 legacy-db\n10.7.7.8 keep');
    assert.equal(resources.get('u1').enabled, false);
    assert.deepEqual(enableCalls, []);
});

test('an adopted resource that was enabled later follows the removal mode again', async () => {
    reset([{ id: 'u1', name: 'legacy-db', address: '10.8.8.8', enabled: false }]);
    await sync('10.8.8.8 legacy-db\n10.7.7.8 keep');
    resources.get('u1').enabled = true;
    // Leaves the source with no sync in between.
    assert.equal((await dryRunAutomation(1)).summary['re-enable'], undefined);
    sourceText = '10.7.7.8 keep';
    assert.equal((await dryRunAutomation(1)).summary.disable, 1);
    assert.equal((await sync('10.7.7.8 keep')).disabled, 1);
    assert.equal(resources.get('u1').enabled, false);
    await sync('10.8.8.8 legacy-db\n10.7.7.8 keep');
    assert.equal(resources.get('u1').enabled, true);
    assert.deepEqual(enableCalls, [['u1', false], ['u1', true]]);
});

test('an adopted resource that was enabled later is managed as active while in the source', async () => {
    reset([{ id: 'u1', name: 'legacy-db', address: '10.8.8.8', enabled: false }]);
    await sync('10.8.8.8 legacy-db\n10.7.7.8 keep');
    resources.get('u1').enabled = true;
    await sync('10.8.8.8 legacy-db\n10.7.7.8 keep');
    assert.equal(ledger.get('10.8.8.8').status, 'active');
    assert.deepEqual(enableCalls, []);
});

test('a removal that stops after disabling the resource is completed on the next sync', async () => {
    reset([{ id: 'u1', name: 'legacy-db', address: '10.8.8.8', enabled: false }]);
    await sync('10.8.8.8 legacy-db\n10.7.7.8 keep');
    resources.get('u1').enabled = true;
    sourceText = '10.7.7.8 keep';
    failQuery = /SET status=.*"disabled"/;
    assert.equal((await runAutomation(1)).failed, 1);
    assert.equal(resources.get('u1').enabled, false);
    await sync('10.7.7.8 keep');
    assert.equal(ledger.get('10.8.8.8').status, 'disabled');
    await sync('10.8.8.8 legacy-db\n10.7.7.8 keep');
    assert.equal(resources.get('u1').enabled, true);
});

test('a resource whose create answer was lost is managed, and disabled once it leaves the source', async () => {
    reset([]);
    loseCreateAnswer = true;
    sourceText = '10.9.9.9 web';
    assert.equal((await runAutomation(1)).failed, 1);
    const [lost] = [...resources.values()];
    assert.equal(ledger.size, 0);
    assert.equal((await sync('10.1.1.1 other')).adopted, 1);
    assert.equal(ledger.get('10.9.9.9').resource_id, lost.id);
    assert.equal(resources.get(lost.id).enabled, false);
    assert.equal(pendingCreates.size, 0);
});

test('a create the address check refuses, or could not run, leaves no pending create behind', async () => {
    for (const code of ['ADDRESS_TAKEN', 'ADDRESS_CHECK_UNAVAILABLE']) {
        reset([]);
        refuseCreate = code;
        sourceText = '10.9.9.9 web';
        failQuery = /DELETE FROM automation_pending_creates/;
        assert.equal((await runAutomation(1)).failed, 1, code);
        assert.equal(pendingCreates.size, 0, code);
        assert.equal(ledger.size, 0, code);
    }
});

test('the dry run reports an address another network uses as blocked, not a create', async () => {
    reset([]);
    otherNetworks = [{ id: 'x1', name: 'office db', address: '10.9.9.0/24', networkId: 'net-other' }];
    sourceText = '10.9.9.9 web\n10.5.5.5 api';
    const plan = await dryRunAutomation(1);
    const byAddress = Object.fromEntries(plan.actions.map(a => [a.address, a]));
    assert.equal(byAddress['10.9.9.9'].action, 'blocked');
    assert.match(byAddress['10.9.9.9'].note, /another network/);
    assert.equal(byAddress['10.5.5.5'].action, 'create');
});

test('the sync skips an address another network uses and counts it as blocked', async () => {
    reset([]);
    otherNetworks = [{ id: 'x1', name: 'office db', address: '10.9.9.0/24', networkId: 'net-other' }];
    const out = await sync('10.9.9.9 web\n10.5.5.5 api');
    assert.equal(out.blocked, 1);
    assert.equal(out.created, 1);
    assert.equal(out.failed, 0);
    assert.deepEqual([...resources.values()].map(r => r.address), ['10.5.5.5']);
    assert.equal(pendingCreates.size, 0);
});

test('the sync and the dry run treat a name that resolves into another network as blocked', async () => {
    reset([]);
    otherNetworks = [{ id: 'x1', name: 'office lan', address: '10.9.9.0/24', networkId: 'net-other' }];
    dnsAnswers['files.example.test'] = ['10.9.9.40'];
    sourceText = 'files.example.test files\n10.5.5.5 api';
    const plan = await dryRunAutomation(1);
    assert.equal(plan.actions.find(a => a.address === 'files.example.test').action, 'blocked');
    const out = await sync(sourceText);
    assert.equal(out.blocked, 1);
    assert.equal(out.created, 1);
    assert.deepEqual([...resources.values()].map(r => r.address), ['10.5.5.5']);
});

test('a name DNS cannot answer for fails without a pending create, and the dry run says so', async () => {
    reset([]);
    dnsAnswers['files.example.test'] = Object.assign(new Error('timeout'), { code: 'ETIMEOUT' });
    sourceText = 'files.example.test files';
    const plan = await dryRunAutomation(1);
    assert.match(plan.actions[0].note, /DNS/);
    assert.equal((await runAutomation(1)).failed, 1);
    assert.equal(pendingCreates.size, 0);
    assert.equal(resources.size, 0);
});

test('an automation may create a wildcard address, and its creates share the run\'s lookups', async () => {
    reset([]);
    const out = await sync('*.example.test all\n10.5.5.5 api');
    assert.equal(out.created, 2);
    assert.equal(createOptions.length, 2);
    assert.ok(createOptions.every(o => o.wildcardAllowed === true));
    assert.equal(typeof createOptions[0].lookup, 'function');
    assert.equal(createOptions[0].lookup, createOptions[1].lookup);
});

test('a network that allows addresses from other networks looks up no names in the dry run or the sync', async () => {
    reset([]);
    crossAllowed = ['net1'];
    otherNetworks = [{ id: 'x1', name: 'office lan', address: '10.9.9.0/24', networkId: 'net-other' }];
    dnsAnswers['files.example.test'] = Object.assign(new Error('timeout'), { code: 'ETIMEOUT' });
    sourceText = 'files.example.test files\n10.9.9.9 web';
    const plan = await dryRunAutomation(1);
    assert.deepEqual(plan.actions.map(a => a.action).sort(), ['create', 'create']);
    const out = await sync(sourceText);
    assert.equal(out.created, 2);
    assert.equal(out.failed, 0);
});

test('an item that overlaps both its own network and another network is blocked in the dry run, as in the sync', async () => {
    reset([{ id: 'r-all', name: 'all', address: '*.example.test', enabled: true }]);
    otherNetworks = [{ id: 'x1', name: 'office lan', address: '10.9.9.0/24', networkId: 'net-other' }];
    dnsAnswers['files.example.test'] = ['10.9.9.40'];
    sourceText = 'files.example.test files';
    const plan = await dryRunAutomation(1);
    assert.equal(plan.actions.find(a => a.address === 'files.example.test').action, 'blocked');
    const out = await sync(sourceText);
    assert.equal(out.blocked, 1);
    assert.equal(out.failed, 0);
});

const json = { source_format: 'json', items_path: '', key_field: 'id', name_field: 'name', address_field: 'ip' };
async function syncItems(items) {
    sourceItems = items;
    return runAutomation(1);
}
async function managing(items, over = {}) {
    reset([]);
    settings = { ...json, ...over, updates_approved: true };
    assert.equal((await syncItems(items)).status, 'ok');
    Object.assign(settings, over);
}
const web = { id: 'k1', ip: '10.1.0.1', name: 'web' };
const db2 = { id: 'k2', ip: '10.1.0.2', name: 'db' };
const resourceOf = (key) => resources.get(ledger.get(key).resource_id);

test('an address and a name that change in the source change the resource, once', async () => {
    await managing([web, db2]);
    const id = ledger.get('k1').resource_id;
    const plan = await (sourceItems = [{ ...web, ip: '10.1.0.9', name: 'web-new' }, db2], dryRunAutomation(1));
    assert.deepEqual([plan.summary, plan.actions[0].current.address, plan.actions[0].address], [{ update: 1, unchanged: 1 }, '10.1.0.1', '10.1.0.9']);
    const out = await syncItems(sourceItems);
    assert.deepEqual([out.status, out.updated, ledger.get('k1').resource_id, ledger.get('k1').address], ['ok', 1, id, '10.1.0.9']);
    assert.deepEqual([resources.get(id).address, resources.get(id).name], ['10.1.0.9', 'web-new']);
    assert.equal((await syncItems(sourceItems)).updated, 0);
});

test('a ledger that already holds the new address does not hide a resource that still has the old one', async () => {
    await managing([web]);
    ledger.get('k1').address = '10.1.0.9';
    await syncItems([{ ...web, ip: '10.1.0.9' }]);
    assert.equal(resourceOf('k1').address, '10.1.0.9');
});

test('a lost update answer is settled by the next sync', async () => {
    await managing([web]);
    loseUpdateAnswer = true;
    assert.equal((await syncItems([{ ...web, ip: '10.1.0.9' }])).failed, 1);
    const next = await syncItems(sourceItems);
    assert.deepEqual([next.status, next.updated, ledger.get('k1').address], ['ok', 0, '10.1.0.9']);
});

test('a resource turned off by hand stays off when it moves, and one the integration turned off returns with its new address', async () => {
    await managing([web, db2]);
    resourceOf('k1').enabled = false;
    await syncItems([{ ...web, ip: '10.1.0.9' }]);
    assert.deepEqual([resourceOf('k1').address, resourceOf('k1').enabled, resourceOf('k2').enabled], ['10.1.0.9', false, false]);
    const out = await syncItems([{ ...web, ip: '10.1.0.9' }, { ...db2, ip: '10.1.0.8' }]);
    assert.deepEqual([out.updated, resourceOf('k2').address, resourceOf('k2').enabled], [1, '10.1.0.8', true]);
});

test('without a name in the source a resource keeps its name, unless the name is its old address', async () => {
    await managing([{ id: 'k1', ip: '10.1.0.1' }, { id: 'k2', ip: '10.1.0.2' }]);
    resourceOf('k2').name = 'named by hand';
    await syncItems([{ id: 'k1', ip: '10.1.0.5' }, { id: 'k2', ip: '10.1.0.6' }]);
    assert.deepEqual([resourceOf('k1').name, resourceOf('k2').name], ['10.1.0.5', 'named by hand']);
});

test('a name that is taken anywhere in the account is not used, and the address still moves', async () => {
    await managing([web]);
    otherNetworks = [{ id: 'x1', name: 'Mail', address: '192.0.2.1', networkId: 'net-other' }];
    const out = await syncItems([{ ...web, ip: '10.1.0.9', name: 'mail' }]);
    assert.deepEqual([out.status, resourceOf('k1').name, resourceOf('k1').address], ['ok', 'web', '10.1.0.9']);
    const { actions } = await dryRunAutomation(1);
    assert.match(actions[0].note, /"mail" is taken/);
});

test('a move that is refused leaves the resource and is reported as a failure', async () => {
    const refusals = [
        () => { otherNetworks = [{ id: 'x1', name: 'office', address: '10.1.0.0/24', networkId: 'net-other' }]; },
        () => { resources.set('r9', { id: 'r9', name: 'taken', address: '10.1.0.9', enabled: true, groups: [] }); },
        () => { alsoManagedElsewhere = [ledger.get('k1').resource_id]; },
    ];
    for (const refuse of refusals) {
        await managing([web]);
        refuse();
        const out = await syncItems([{ ...web, ip: '10.1.0.9' }]);
        assert.deepEqual([out.status, out.failed, resourceOf('k1').address, ledger.get('k1').address], ['warning', 1, '10.1.0.1', '10.1.0.1']);
        assert.match(out.error, /can't move to 10\.1\.0\.9/);
    }
});

test('a resource another integration also manages is not renamed, when it is managed or adopted', async () => {
    await managing([web]);
    alsoManagedElsewhere = [ledger.get('k1').resource_id, 'u5'];
    resources.set('u5', { id: 'u5', name: 'theirs', address: '10.1.0.5', enabled: true, groups: [] });
    const out = await syncItems([{ ...web, name: 'other' }, { id: 'k5', ip: '10.1.0.5', name: 'mine' }]);
    assert.deepEqual([out.status, out.adopted, resourceOf('k1').name, resourceOf('k5').name], ['ok', 1, 'web', 'theirs']);
});

test('a resource deleted by hand is created again, and one that also left the source is forgotten', async () => {
    await managing([web, db2]);
    const old = ledger.get('k1').resource_id;
    resources.clear();
    const out = await syncItems([web]);
    assert.deepEqual([out.status, out.created, out.failed, ledger.size], ['ok', 1, 0, 1]);
    assert.notEqual(ledger.get('k1').resource_id, old);
    assert.equal(resourceOf('k1').address, web.ip);
});

test('a resource NetBird does not confirm as deleted is not created again', async () => {
    await managing([web]);
    const id = ledger.get('k1').resource_id;
    resources.delete(id);
    unconfirmed.add(id);
    const out = await syncItems([web]);
    assert.deepEqual([out.failed, out.created, ledger.get('k1').resource_id], [1, 0, id]);
});

test('a recreate whose answer was lost stays tracked, also when the item then leaves the source', async () => {
    await managing([web, db2]);
    resources.delete(ledger.get('k1').resource_id);
    loseCreateAnswer = true;
    assert.equal((await syncItems([web, db2])).failed, 1);
    const out = await syncItems([db2]);
    assert.deepEqual([out.status, out.disabled, resourceOf('k1').enabled], ['ok', 1, false]);
});

test('the first update waits for approval of exactly what was reviewed', async () => {
    const moved = { ...web, ip: '10.1.0.9' };
    await managing([web, db2], { updates_approved: false });
    assert.equal((await syncItems([web, db2])).status, 'ok');
    assert.equal(settings.updates_approved, false);
    const stopped = await syncItems([moved, db2, { id: 'k3', ip: '10.1.0.3', name: 'new' }]);
    sourceItems = [moved, db2];
    assert.deepEqual([stopped.status, stopped.created, resourceOf('k1').address], ['warning', 0, '10.1.0.1']);
    assert.match(stopped.error, /update or recreate 1 existing/);
    const { planId, firstUpdate, updating } = await dryRunAutomation(1);
    assert.deepEqual([firstUpdate, updating], [true, 1]);
    sourceItems = [{ ...moved, ip: '10.1.0.10' }, db2];
    await assert.rejects(approveAutomation(1, { planId }), /list changed/);
    assert.equal(settings.updates_approved, false);
    sourceItems = [moved, db2];
    assert.equal((await approveAutomation(1, { planId })).updated, 1);
    assert.equal(resourceOf('k1').address, '10.1.0.9');
    assert.equal((await syncItems([{ ...moved, name: 'later' }, db2])).updated, 1);
});

test('recreating a resource, by a create or by an adoption, also waits for the first approval', async () => {
    for (const standIn of [[], [{ id: 'u7', name: 'by hand', address: web.ip, enabled: true, groups: [] }]]) {
        await managing([web], { updates_approved: false });
        resources.clear();
        for (const r of standIn) resources.set(r.id, r);
        const out = await syncItems([web]);
        assert.deepEqual([out.status, out.created, out.adopted, resources.size], ['warning', 0, 0, standIn.length]);
    }
});

test('approving removals does not approve a first update that was not there', async () => {
    await managing([web, db2], { updates_approved: false, max_close_percent: 20 });
    assert.equal((await syncItems([web])).status, 'warning');
    await approveAutomation(1, { planId: (await dryRunAutomation(1)).planId });
    assert.equal(settings.updates_approved, false);
});

test('a moved address counts toward the removal limit, unless nothing is ever removed', async () => {
    const items = [web, { ...db2, ip: '10.1.0.9' }];
    await managing([web, db2], { max_close_percent: 20 });
    const out = await syncItems(items);
    assert.deepEqual([out.status, resourceOf('k2').address], ['warning', '10.1.0.2']);
    assert.match(out.error, /disable or move 1 of 2/);
    removalMode = 'none';
    assert.equal((await syncItems(items)).updated, 1);
});

test('an approval covers every write the review showed, so a server that returns after the review stops it', async () => {
    await managing([web, db2], { updates_approved: false });
    await syncItems([web]);
    assert.equal(resourceOf('k2').enabled, false);
    sourceItems = [{ ...web, ip: '10.1.0.9' }];
    const { planId } = await dryRunAutomation(1);
    sourceItems = [...sourceItems, db2];
    await assert.rejects(approveAutomation(1, { planId }), /list changed/);
    assert.equal(resourceOf('k2').enabled, false);
});

test('two new items with one address create one resource, and the other is reported', async () => {
    for (const ip of ['10.1.0.1', '10.1.0.1/32']) {
        reset([]);
        settings = { ...json };
        const out = await syncItems([web, { id: 'k9', ip, name: 'twin' }]);
        assert.deepEqual([out.created, out.adopted, out.failed, [...ledger.keys()]], [1, 0, 1, ['k1']]);
    }
});

test('a recreate whose answer was lost is found even when the old resource can no longer be confirmed as deleted', async () => {
    await managing([web, db2]);
    const old = ledger.get('k1').resource_id;
    resources.delete(old);
    loseCreateAnswer = true;
    await syncItems([web, db2]);
    unconfirmed.add(old);
    const out = await syncItems([db2]);
    assert.deepEqual([out.failed, out.disabled, resourceOf('k1').enabled], [0, 1, false]);
});

test('a resource enabled by hand after a removal counts toward the limit when it moves', async () => {
    await managing([web, db2], { max_close_percent: 20 });
    settings.max_close_percent = 100;
    await syncItems([db2]);
    settings.max_close_percent = 20;
    resourceOf('k1').enabled = true;
    assert.equal((await syncItems([{ ...web, ip: '10.1.0.9' }, db2])).status, 'warning');
    assert.equal(resourceOf('k1').address, '10.1.0.1');
});

test('a resource that left the source and that NetBird neither lists nor confirms as deleted is reported, not removed', async () => {
    await managing([web, db2]);
    const id = ledger.get('k1').resource_id;
    resources.delete(id);
    unconfirmed.add(id);
    const out = await syncItems([db2]);
    assert.deepEqual([out.failed, out.disabled, ledger.has('k1')], [1, 0, true]);
    assert.deepEqual(enableCalls, []);
});

test('a profile that a move also attaches is shown, and a review is refused once the resource lost another group', async () => {
    await managing([web]);
    profiles = ['g-a', 'g-b'].map((group_id, i) => ({ id: i + 1, group_id, groupId: group_id, shared: true }));
    settings.profile_ids = [1, 2];
    resourceOf('k1').groups = ['g-a'];
    sourceItems = [{ ...web, ip: '10.1.0.9' }];
    const { planId, actions } = await dryRunAutomation(1);
    assert.match(actions[0].note, /address 10\.1\.0\.1 → 10\.1\.0\.9, will attach the configured Access Profile/);
    resourceOf('k1').groups = [];
    await assert.rejects(approveAutomation(1, { planId }), /list changed/);
    await syncItems(sourceItems);
    assert.deepEqual([resourceOf('k1').address, resourceOf('k1').groups], ['10.1.0.9', ['g-a', 'g-b']]);
});

test('a review is refused when a resource it removes was changed, or when a new description would be written', async () => {
    await managing([web, db2], { max_close_percent: 0, description_field: 'about' });
    sourceItems = [db2];
    const removal = await dryRunAutomation(1);
    resourceOf('k1').address = '10.1.0.77';
    await assert.rejects(approveAutomation(1, { planId: removal.planId }), /list changed/);
    sourceItems = [web, db2, { id: 'k3', ip: '10.1.0.3', name: 'new', about: 'first' }];
    const { planId } = await dryRunAutomation(1);
    sourceItems = [web, db2, { ...sourceItems[2], about: 'second' }];
    await assert.rejects(approveAutomation(1, { planId }), /list changed/);
});

test('nothing is written when the target network answers without a network', async () => {
    await managing([web]);
    targetNetwork = { status: 200, body: null };
    const out = await syncItems([{ ...web, ip: '10.1.0.9' }]);
    assert.deepEqual([out.status, resourceOf('k1').address], ['error', '10.1.0.1']);
});

test('a review is refused when the resource it moves joined a group in the meantime', async () => {
    await managing([web]);
    sourceItems = [{ ...web, ip: '10.1.0.9' }];
    const { planId } = await dryRunAutomation(1);
    resourceOf('k1').groups = [{ id: 'g-temporary' }];
    await assert.rejects(approveAutomation(1, { planId }), /list changed/);
    assert.equal(resourceOf('k1').address, '10.1.0.1');
});

test('a restored integration that would rename the resources it finds waits for the first approval', async () => {
    reset([{ id: 'u1', name: 'old name', address: web.ip, enabled: true }]);
    settings = { ...json, updates_approved: false };
    assert.equal((await syncItems([web])).status, 'warning');
    assert.equal(resources.get('u1').name, 'old name');
    await approveAutomation(1, { planId: (await dryRunAutomation(1)).planId });
    assert.equal(resources.get('u1').name, 'web');
});

test('a profile that could not be attached is reported, and the next sync attaches it', async () => {
    await managing([web]);
    profiles = [{ id: 1, groupId: 'g-a', shared: true }];
    settings.profile_ids = [1];
    refuseGroups = true;
    const out = await syncItems([{ ...web, ip: '10.1.0.9' }]);
    assert.deepEqual([out.status, out.failed, resourceOf('k1').address], ['warning', 1, '10.1.0.9']);
    refuseGroups = false;
    assert.equal((await syncItems(sourceItems)).profiled, 1);
});

const replacement = { id: 'k9', ip: '10.1.0.1', name: 'web new' };

test('a new record gets its own resource on the address of a resource that was turned off when its record left', async () => {
    await managing([web, db2]);
    await syncItems([db2]);
    const old = ledger.get('k1').resource_id;
    resources.get(old).groups = ['customer'];
    const out = await syncItems([replacement, db2]);
    assert.deepEqual([out.status, out.created, out.adopted], ['ok', 1, 0]);
    assert.notEqual(ledger.get('k9').resource_id, old);
    assert.deepEqual([resources.get(old).enabled, resources.get(old).groups, resourceOf('k9').groups], [false, ['customer'], []]);
});

test('a server that is replaced on the same address is replaced in one sync, in both removal modes', async () => {
    for (const mode of ['disable', 'delete']) {
        await managing([web, db2]);
        removalMode = mode;
        const old = ledger.get('k1').resource_id;
        sourceItems = [replacement, db2];
        const { summary } = await dryRunAutomation(1);
        assert.deepEqual([summary.create, summary[mode], summary.overlap], [1, 1, undefined]);
        const out = await syncItems([replacement, db2]);
        assert.deepEqual([out.status, out.created, out.disabled, out.failed], ['ok', 1, 1, 0], out.error);
        assert.equal(resources.has(old) && resources.get(old).enabled !== false, false);
        assert.equal(resourceOf('k9').address, '10.1.0.1');
    }
});

test('an existing resource can move to the address of a record that left', async () => {
    await managing([web, db2]);
    const out = await syncItems([{ ...db2, ip: '10.1.0.1' }]);
    assert.deepEqual([out.status, resourceOf('k2').address, resourceOf('k1').enabled], ['ok', '10.1.0.1', false]);
});

test('the old resource keeps the address while it is on, is wider than the address, or is used by another integration', async () => {
    const blocked = async (rest = db2) => {
        const out = await syncItems([replacement, rest]);
        assert.deepEqual([out.created, out.failed, ledger.has('k9')], [0, 1, false]);
    };
    await managing([web, db2]);
    await syncItems([db2]);
    resourceOf('k1').enabled = true;
    removalMode = 'none';
    await blocked();

    const far = { ...db2, ip: '10.1.9.9' };
    await managing([{ ...web, ip: '10.1.0.0/30' }, far]);
    await blocked(far);

    await managing([web, db2]);
    await syncItems([db2]);
    alsoManagedElsewhere = [ledger.get('k1').resource_id];
    await blocked();
});

test('a sync that waits too long for another one is skipped without a failed run', async () => {
    const { inProcessBackend } = require('./helpers/in-process-locks');
    const { _setLockBackendForTest } = require('../lib/locks');
    await managing([web, db2]);
    failQuery = /INSERT INTO automation_runs|last_run_at=NOW/;
    _setLockBackendForTest({ ...inProcessBackend, lock: async () => { throw Object.assign(new Error('canceling statement due to lock timeout'), { code: '55P03' }); } });
    try {
        assert.deepEqual(await runAutomation(1), { skipped: true, reason: 'already running' });
        await assert.rejects(approveAutomation(1, { planId: 'p' }), { status: 409, message: /A sync is running/ });
        assert.notEqual(failQuery, null);
    } finally {
        _setLockBackendForTest(inProcessBackend);
        failQuery = null;
    }
});

test('a new record on the address of a resource that another integration also manages keeps that resource', async () => {
    await managing([web, db2]);
    const shared = ledger.get('k1').resource_id;
    alsoManagedElsewhere = [shared];
    const out = await syncItems([replacement, db2]);
    assert.deepEqual([out.created, out.adopted, out.failed, ledger.get('k9').resource_id, ledger.has('k1'), resources.get(shared).enabled], [0, 0, 0, shared, false, true]);
});

test('a record that returns stays off while another resource uses its address, and only one of two comes back', async () => {
    await managing([web, db2]);
    await syncItems([replacement, db2]);
    const out = await syncItems([web, replacement, db2]);
    assert.deepEqual([out.status, out.failed, resourceOf('k1').enabled], ['warning', 1, false]);
    assert.match(out.error, /can't turn it on again: "web new" now uses 10\.1\.0\.1/);

    await syncItems([db2]);
    assert.deepEqual([resourceOf('k1').enabled, resourceOf('k9').enabled], [false, false]);
    assert.equal((await syncItems([web, replacement, db2])).failed, 1);
    assert.deepEqual([resourceOf('k1').enabled, resourceOf('k9').enabled], [true, false]);
});

test('of two unmanaged resources with one address, the one that is on is taken over', async () => {
    reset([{ id: 'old', name: 'old', address: '10.1.0.1', enabled: false }, { id: 'now', name: 'now', address: '10.1.0.1/32', enabled: true }]);
    settings = { ...json };
    await syncItems([web]);
    assert.equal(ledger.get('k1').resource_id, 'now');

    reset([{ id: 'same', name: 'same', address: '10.1.0.1/32' }, { id: 'exact', name: 'exact', address: '10.1.0.1' }]);
    settings = { ...json };
    await syncItems([web]);
    assert.equal(ledger.get('k1').resource_id, 'exact');
});

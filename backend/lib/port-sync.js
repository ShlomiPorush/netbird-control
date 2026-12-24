const { pool } = require('./core');
const { withLock } = require('./locks');
const { netbirdReq, bustNbCaches, currentTenantAccount } = require('./netbird');
const { nbListBody } = require('./pure');
const { planPorts, planId, profileAccess, settlePending, followPolicies, policyBody, policyFingerprint, WHOLE_ADDRESS } = require('./port-plan');

const tnt = () => currentTenantAccount() || '';
const policyPath = (id) => '/api/policies/' + encodeURIComponent(id);
const endpointsOf = (address, ports) => ports.map((p) => (p === WHOLE_ADDRESS ? address : `${address}:${p}`));

let deps = {};
function initPortSync(d) { deps = d; }

async function readList(path, what) {
    const list = nbListBody(await netbirdReq('GET', path));
    if (!list) throw new Error(`Couldn't read the ${what} from NetBird, so no ports were changed.`);
    return list;
}

const LEDGER_READY = 'integration_port_policies';

async function moveLedgerToIntegrations() {
    await pool.query(
        `WITH first_time AS (INSERT INTO coordination (key, value) VALUES ($1, 'ready') ON CONFLICT (key) DO NOTHING RETURNING key)
         INSERT INTO integration_port_policies (tenant, automation_id, address, resource_id, policy_id, server_names, pending_ref, pending_at)
         SELECT p.tenant, a.id, p.address, p.resource_id, p.policy_id, p.server_names, p.pending_ref, p.pending_at
           FROM first_time, port_policies p JOIN automations a ON a.tenant = p.tenant AND a.kind = 'ports'`,
        [LEDGER_READY]);
}

async function assertLedgerReady() {
    const ready = await pool.query('SELECT 1 FROM coordination WHERE key=$1', [LEDGER_READY]);
    if (!ready.rows.length) throw Object.assign(new Error('NetBird Control is restarting or shutting down. Try again in a minute.'), { status: 503 });
}

async function readPortPolicies() {
    const found = await pool.query(
        `SELECT p.* FROM integration_port_policies p JOIN automations a ON a.id = p.automation_id AND a.tenant = p.tenant AND a.kind = 'ports'
         WHERE p.tenant=$1 ORDER BY p.address`, [tnt()]);
    return found.rows;
}

async function readLedger() {
    const [rows, created, addresses] = await Promise.all([
        readPortPolicies(),
        pool.query('SELECT * FROM port_resources WHERE tenant=$1', [tnt()]),
        pool.query('SELECT resource_id FROM automation_resources WHERE tenant=$1', [tnt()]),
    ]);
    return { rows, created: created.rows, addressesIds: addresses.rows.map((r) => r.resource_id) };
}

const SYNC_BUSY = 'SYNC_BUSY';
const syncBusy = () => Object.assign(new Error('A sync is running. Try again in a minute.'), { status: 409, code: SYNC_BUSY });

const PG_LOCK_TIMEOUT = '55P03';
const oneSyncAtATime = (row, fn) => withLock('automation', [tnt(), 'resources'], fn, { waitMs: row.wait_minutes * 60000 })
    .catch((e) => { throw e.code === PG_LOCK_TIMEOUT ? syncBusy() : e; });

async function readAccess(profileId, policies) {
    const found = await pool.query('SELECT group_id, policy_id FROM access_profiles WHERE id=$1 AND tenant=$2 AND shared IS NOT FALSE', [profileId, tnt()]);
    if (!found.rows.length) throw new Error('The Access Profile of this integration no longer exists. Choose another one.');
    const { group_id: groupId, policy_id: policyId } = found.rows[0];
    return profileAccess(policies.find((p) => p.id === policyId), groupId);
}

async function findRefusedAddresses(entries) {
    const refused = new Map();
    for (const { address, create } of entries.filter((e) => e.create)) {
        try { await deps.assertResourceCreatable(create.networkId, address); }
        catch (e) {
            if (e.status !== 400) throw e;
            refused.set(address, e.message);
        }
    }
    return refused;
}

async function preparePlan(row, { records, issues }) {
    const [policies, networkList, inventory, ledger] = await Promise.all([
        readList('/api/policies', 'policies'), readList('/api/networks', 'networks'), deps.readResourceInventory(), readLedger(),
    ]);
    const networks = new Map(networkList.map((n) => [String(n.id), n]));
    const linkNetworks = await deps.guardedLinkNetworks();
    const access = await readAccess((row.profile_ids || [])[0], policies);
    const allRows = followPolicies(settlePending(ledger.rows, policies), policies, inventory);
    const inputs = {
        records, issues, inventory, networks, policies, rows: allRows.filter((r) => r.automation_id === row.id), otherRows: allRows.filter((r) => r.automation_id !== row.id),
        addressesIds: ledger.addressesIds, created: ledger.created, access, linkNetworks,
        target: { bySite: !!row.port_mapping.siteField, siteNetworks: row.site_networks, networkId: row.network_id },
        keepOpen: row.removal_mode === 'none', ignoredPolicy: deps.isAppPolicy, maxClosePercent: row.max_close_percent,
    };
    const draft = planPorts(inputs);
    const refusedAddresses = await findRefusedAddresses(draft.entries);
    const plan = refusedAddresses.size ? planPorts({ ...inputs, refusedAddresses }) : draft;
    return { plan, access, allRows, policies, id: planId(plan, access) };
}

async function previewPortSync(row, source) {
    const { plan, id } = await preparePlan(row, source);
    return { kind: 'ports', planId: id, ...plan };
}

async function saveLedger(rows) {
    for (const r of rows.filter((x) => x.settled || x.moved)) {
        await pool.query(`UPDATE integration_port_policies SET policy_id=$4, resource_id=$5, pending_ref='', pending_at=NULL WHERE tenant=$1 AND automation_id=$2 AND address=$3`,
            [tnt(), r.automation_id, r.address, r.policy_id, r.resource_id]);
    }
}

async function saveTarget(id, address, resource) {
    await pool.query(
        `INSERT INTO integration_port_policies (tenant, automation_id, address, resource_id) VALUES ($1,$2,$3,$4)
         ON CONFLICT (tenant, automation_id, address) DO UPDATE SET resource_id=EXCLUDED.resource_id`,
        [tnt(), id, address, resource.id]);
}

async function createResource(entry) {
    const { networkId, name } = entry.create;
    const out = await deps.createClientResource(networkId, {
        name, address: entry.address, description: '', groups: [], policies: [],
    });
    await pool.query(
        'INSERT INTO port_resources (tenant, resource_id, network_id, address) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING',
        [tnt(), out.resource.id, networkId, entry.address]);
    return { id: out.resource.id, type: out.resource.type, networkId };
}

async function writePolicy(id, entry, access, policies) {
    const resource = entry.resource || await createResource(entry);
    if (entry.policyId) {
        const { description } = policies.find((p) => p.id === entry.policyId);
        const resp = await netbirdReq('PUT', policyPath(entry.policyId), policyBody({ ...entry, resource, access, description }));
        if (!deps.nbWriteOk(resp)) throw new Error(`NetBird didn't save the policy: ${resp.raw || resp.error || resp.status}`);
        await saveTarget(id, entry.address, resource);
        return;
    }
    await saveTarget(id, entry.address, resource);
    const body = policyBody({ ...entry, resource, access });
    await pool.query(`UPDATE integration_port_policies SET policy_id='', pending_ref=$4, pending_at=NOW() WHERE tenant=$1 AND automation_id=$2 AND address=$3`, [tnt(), id, entry.address, policyFingerprint(body)]);
    const resp = await netbirdReq('POST', '/api/policies', body);
    const policyId = deps.nbWriteOk(resp) && resp.body && resp.body.id;
    if (!policyId && (deps.nbUnclear(resp) || deps.nbWriteOk(resp))) throw new Error("NetBird didn't confirm the new policy. It is checked again on the next sync.");
    await pool.query(`UPDATE integration_port_policies SET policy_id=$4, pending_ref='', pending_at=NULL WHERE tenant=$1 AND automation_id=$2 AND address=$3`, [tnt(), id, entry.address, policyId || '']);
    if (!policyId) throw new Error(`NetBird refused the new policy: ${resp.raw || resp.error || resp.status}`);
}

async function saveServerNames(id, entries) {
    for (const e of entries.filter((x) => x.serverNames && x.state !== 'blocked')) {
        await pool.query('UPDATE integration_port_policies SET server_names=$4 WHERE tenant=$1 AND automation_id=$2 AND address=$3 AND server_names IS DISTINCT FROM $4::jsonb', [tnt(), id, e.address, JSON.stringify(e.serverNames)]);
    }
}

async function removePolicy(id, address, policyId) {
    if (policyId) {
        const resp = await netbirdReq('DELETE', policyPath(policyId));
        if (!deps.nbWriteOk(resp, true)) throw new Error(`NetBird didn't confirm that the policy was deleted: ${resp.raw || resp.error || resp.status}`);
    }
    await pool.query('DELETE FROM integration_port_policies WHERE tenant=$1 AND automation_id=$2 AND address=$3', [tnt(), id, address]);
}

async function removeCreatedResource(r) {
    if (!r.gone && !(await deps.deleteUnusedResource(r.networkId, r.id))) return;
    await pool.query('DELETE FROM port_resources WHERE tenant=$1 AND resource_id=$2', [tnt(), r.id]);
}

async function applyPlan(id, plan, access, policies) {
    const opened = [], closed = [], updated = [], failures = [], unwritten = new Set();
    const attempt = async (address, fn) => {
        try { await fn(); return true; } catch (e) {
            failures.push(`${address}: ${e.message}`);
            console.error('[port sync] %s failed: %s', address, e.message);
            return false;
        }
    };
    for (const entry of plan.entries.filter((e) => e.writePolicy || e.removePolicy)) {
        const done = await attempt(entry.address, () => (entry.writePolicy ? writePolicy(id, entry, access, policies) : removePolicy(id, entry.address, entry.policyId)));
        if (done) {
            opened.push(...endpointsOf(entry.address, entry.open));
            closed.push(...endpointsOf(entry.address, entry.close));
            if (entry.policyId && entry.writePolicy && !entry.open.length && !entry.close.length) updated.push(entry.address);
            continue;
        }
        unwritten.add(entry);
        if (entry.misplacedPolicyId) await attempt(entry.address, () => removePolicy(id, entry.address, entry.misplacedPolicyId));
    }
    const written = plan.entries.filter((e) => !unwritten.has(e));
    for (const { address, resource, rename } of written.filter((e) => e.rename)) {
        const done = await attempt(address, () => deps.updateResource(resource.networkId, resource.id, { name: rename }));
        if (done && !updated.includes(address)) updated.push(address);
    }
    await saveServerNames(id, written);
    for (const r of plan.removeResources) await attempt(r.address, () => removeCreatedResource(r));
    bustNbCaches('policies', 'gref', 'usage');
    return { opened, closed, updated, failures };
}

function staleReview() {
    return Object.assign(new Error('The list changed since you reviewed it. Review it again.'), { status: 409, code: 'PLAN_CHANGED' });
}

const runPortSync = (row, source, { approvedPlanId = null } = {}) => oneSyncAtATime(row, async () => {
    const { plan, access, allRows, policies, id } = await preparePlan(row, source);
    if (approvedPlanId !== null && approvedPlanId !== id) throw staleReview();
    await saveLedger(allRows);
    if (approvedPlanId === null && plan.overLimit) {
        return {
            plan, opened: [], closed: [], updated: [], failures: [],
            stopped: `This sync would close ${plan.closeUnits} of ${plan.openUnits} open ports, more than the ${row.max_close_percent}% limit, so nothing was changed. Review it to continue`,
        };
    }
    if (approvedPlanId !== null) await pool.query('UPDATE automations SET enabled=TRUE WHERE id=$1 AND tenant=$2', [row.id, tnt()]);
    return { plan, ...(await applyPlan(row.id, plan, access, policies)), stopped: '' };
});

const closeIntegrationPorts = (row) => oneSyncAtATime(row, async () => {
    const ledger = await readLedger();
    const isOwn = (r) => r.automation_id === row.id;
    if (!ledger.rows.some(isOwn) && !ledger.created.length) return;
    const allRows = settlePending(ledger.rows, await readList('/api/policies', 'policies'));
    const rows = allRows.filter(isOwn);
    if (rows.some((r) => r.unresolved)) throw Object.assign(new Error("NetBird hasn't confirmed the last change yet."), { status: 409 });
    await saveLedger(allRows);
    try {
        for (const r of rows) await removePolicy(row.id, r.address, r.policy_id);
        for (const c of ledger.created) await removeCreatedResource({ id: c.resource_id, networkId: c.network_id });
    } finally {
        bustNbCaches('policies', 'gref', 'usage');
    }
});

const keepIntegrationPorts = (row) => oneSyncAtATime(row, async () => {
    await pool.query(
        `DELETE FROM port_resources c USING integration_port_policies own
          WHERE c.tenant=$1 AND own.tenant=$1 AND own.automation_id=$2 AND own.resource_id=c.resource_id
            AND NOT EXISTS (SELECT 1 FROM integration_port_policies other JOIN automations a ON a.id = other.automation_id AND a.tenant = other.tenant
                             WHERE other.tenant=$1 AND other.automation_id<>$2 AND other.resource_id=c.resource_id)`, [tnt(), row.id]);
    await pool.query('DELETE FROM integration_port_policies WHERE tenant=$1 AND automation_id=$2', [tnt(), row.id]);
});

module.exports = { initPortSync, previewPortSync, runPortSync, closeIntegrationPorts, keepIntegrationPorts, staleReview, SYNC_BUSY, syncBusy, oneSyncAtATime, readPortPolicies, moveLedgerToIntegrations, assertLedgerReady };

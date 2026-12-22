const crypto = require('crypto');
const { pool } = require('./core');
const { netbirdReq, bustNbCaches, currentTenantAccount } = require('./netbird');
const { nbListBody } = require('./pure');
const { parseSource, planPorts, planId, profileAccess, settlePending, policyBody, WHOLE_ADDRESS } = require('./port-plan');

const tnt = () => currentTenantAccount() || '';
const policyPath = (id) => '/api/policies/' + encodeURIComponent(id);
const endpointsOf = (address, ports) => ports.map((p) => (p === WHOLE_ADDRESS ? address : `${address}:${p}`));

let deps = {};
function initPortSync(d) { deps = d; }

async function readList(path, what) {
    const list = nbListBody(await netbirdReq('GET', path));
    if (!list) throw new Error(`Couldn't read the ${what} from NetBird, so nothing was changed.`);
    return list;
}

async function readLedger() {
    const [rows, created] = await Promise.all([
        pool.query('SELECT * FROM port_policies WHERE tenant=$1 ORDER BY address', [tnt()]),
        pool.query('SELECT * FROM port_resources WHERE tenant=$1', [tnt()]),
    ]);
    return { rows: rows.rows, created: created.rows };
}

async function readAccess(profileId, policies) {
    const found = await pool.query('SELECT group_id, policy_id FROM access_profiles WHERE id=$1 AND tenant=$2 AND shared IS NOT FALSE', [profileId, tnt()]);
    if (!found.rows.length) throw new Error('The Access Profile of this integration no longer exists. Choose another one.');
    const { group_id: groupId, policy_id: policyId } = found.rows[0];
    return profileAccess(policies.find((p) => p.id === policyId), groupId);
}

async function refuseUncreatable(plan) {
    for (const entry of plan.entries.filter((e) => e.create)) {
        try { await deps.assertResourceCreatable(entry.create.networkId, entry.address); }
        catch (e) {
            if (e.status !== 400) throw e;
            for (const s of entry.servers) plan.issues.push({ id: s.id, name: s.name, value: endpointsOf(entry.address, [s.port])[0], reason: e.message });
            plan.summary.open -= entry.open.length;
            plan.summary.newAddresses--;
            if (entry.open.includes(WHOLE_ADDRESS)) plan.summary.wholeAddresses--;
            Object.assign(entry, { state: 'blocked', note: e.message, create: null, writePolicy: false, open: [], removePolicy: !!entry.policyId });
        }
    }
    plan.summary.issues = plan.issues.length;
}

async function preparePlan(row, sourceBody) {
    const { records, issues } = parseSource(sourceBody);
    const [policies, networkList, inventory, ledger] = await Promise.all([
        readList('/api/policies', 'policies'), readList('/api/networks', 'networks'), deps.readResourceInventory(), readLedger(),
    ]);
    const networks = new Map(networkList.map((n) => [String(n.id), n]));
    const linkNetworks = await deps.guardedLinkNetworks();
    const access = await readAccess((row.profile_ids || [])[0], policies);
    const rows = settlePending(ledger.rows, policies);
    const plan = planPorts({
        records, issues, inventory, networks, policies, rows, created: ledger.created, access, linkNetworks,
        siteNetworks: row.site_networks || {}, ignoredPolicy: deps.isAppPolicy, maxClosePercent: row.max_close_percent,
    });
    await refuseUncreatable(plan);
    return { plan, access, rows, id: planId(plan, access) };
}

async function previewPortSync(row, sourceBody) {
    const { plan, id } = await preparePlan(row, sourceBody);
    return { kind: 'ports', planId: id, ...plan };
}

async function saveSettled(rows) {
    for (const r of rows.filter((x) => x.settled)) {
        await pool.query(`UPDATE port_policies SET policy_id=$3, pending_ref='', pending_at=NULL WHERE tenant=$1 AND address=$2`, [tnt(), r.address, r.policy_id]);
    }
}

async function followResources(entries) {
    for (const { address, resource } of entries.filter((e) => e.resource && e.state !== 'blocked')) {
        await pool.query('UPDATE port_policies SET resource_id=$3, network_id=$4 WHERE tenant=$1 AND address=$2 AND (resource_id, network_id) IS DISTINCT FROM ($3, $4)',
            [tnt(), address, resource.id, resource.networkId]);
    }
}

async function createResource(entry) {
    const { networkId, name } = entry.create;
    const out = await deps.createClientResource(networkId, {
        name, address: entry.address, description: 'Created by NetBird Control from the customer list.', groups: [], policies: [],
    });
    await pool.query(
        'INSERT INTO port_resources (tenant, resource_id, network_id, address) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING',
        [tnt(), out.resource.id, networkId, entry.address]);
    return { id: out.resource.id, type: out.resource.type, networkId };
}

async function writePolicy(entry, access) {
    await pool.query(
        `INSERT INTO port_policies (tenant, address, network_id, resource_id) VALUES ($1,$2,$3,$4) ON CONFLICT (tenant, address) DO NOTHING`,
        [tnt(), entry.address, entry.resource ? entry.resource.networkId : entry.create.networkId, entry.resource ? entry.resource.id : '']);
    const resource = entry.resource || await createResource(entry);
    await pool.query('UPDATE port_policies SET network_id=$3, resource_id=$4 WHERE tenant=$1 AND address=$2', [tnt(), entry.address, resource.networkId, resource.id]);
    if (entry.policyId) {
        const resp = await netbirdReq('PUT', policyPath(entry.policyId), policyBody({ ...entry, resource, access }));
        if (!deps.nbWriteOk(resp)) throw new Error(`NetBird didn't save the policy: ${resp.raw || resp.error || resp.status}`);
        return;
    }
    const ref = crypto.randomBytes(8).toString('hex');
    await pool.query(`UPDATE port_policies SET policy_id='', pending_ref=$3, pending_at=NOW() WHERE tenant=$1 AND address=$2`, [tnt(), entry.address, ref]);
    const resp = await netbirdReq('POST', '/api/policies', policyBody({ ...entry, resource, access, ref }));
    const id = deps.nbWriteOk(resp) && resp.body && resp.body.id;
    if (!id && (deps.nbUnclear(resp) || deps.nbWriteOk(resp))) throw new Error("NetBird didn't confirm the new policy. It is checked again on the next sync.");
    await pool.query(`UPDATE port_policies SET policy_id=$3, pending_ref='', pending_at=NULL WHERE tenant=$1 AND address=$2`, [tnt(), entry.address, id || '']);
    if (!id) throw new Error(`NetBird refused the new policy: ${resp.raw || resp.error || resp.status}`);
}

async function removePolicy(address, policyId) {
    if (policyId) {
        const resp = await netbirdReq('DELETE', policyPath(policyId));
        if (!deps.nbWriteOk(resp, true)) throw new Error(`NetBird didn't confirm that the policy was deleted: ${resp.raw || resp.error || resp.status}`);
    }
    await pool.query('DELETE FROM port_policies WHERE tenant=$1 AND address=$2', [tnt(), address]);
}

async function removeCreatedResource(r) {
    if (!r.gone && !(await deps.deleteUnusedResource(r.networkId, r.id))) return;
    await pool.query('DELETE FROM port_resources WHERE tenant=$1 AND resource_id=$2', [tnt(), r.id]);
}

async function applyPlan(plan, access) {
    const opened = [], closed = [], updated = [], failures = [];
    const attempt = async (address, fn) => {
        try { await fn(); return true; } catch (e) {
            failures.push(`${address}: ${e.message}`);
            console.error('[port sync] %s failed: %s', address, e.message);
            return false;
        }
    };
    for (const entry of plan.entries.filter((e) => e.writePolicy || e.removePolicy)) {
        const done = await attempt(entry.address, () => (entry.writePolicy ? writePolicy(entry, access) : removePolicy(entry.address, entry.policyId)));
        if (done) {
            opened.push(...endpointsOf(entry.address, entry.open));
            closed.push(...endpointsOf(entry.address, entry.close));
            if (entry.policyId && entry.writePolicy && !entry.open.length && !entry.close.length) updated.push(entry.address);
        } else if (entry.writePolicy && entry.misplacedPolicyId) {
            await attempt(entry.address, () => removePolicy(entry.address, entry.misplacedPolicyId));
        }
    }
    for (const r of plan.removeResources) await attempt(r.address, () => removeCreatedResource(r));
    bustNbCaches('policies', 'gref', 'usage');
    return { opened, closed, updated, failures };
}

function staleReview() {
    return Object.assign(new Error('The list changed since you reviewed it. Review it again.'), { status: 409, code: 'PLAN_CHANGED' });
}

async function runPortSync(row, sourceBody, { approvedPlanId = null } = {}) {
    const { plan, access, rows, id } = await preparePlan(row, sourceBody);
    if (approvedPlanId !== null && approvedPlanId !== id) throw staleReview();
    if (approvedPlanId === null && plan.overLimit) {
        return {
            plan, opened: [], closed: [], updated: [], failures: [],
            stopped: `This sync would close ${plan.closeUnits} of ${plan.openUnits} open ports, more than the ${row.max_close_percent}% limit, so nothing was changed. Review it to continue`,
        };
    }
    if (approvedPlanId !== null) await pool.query('UPDATE automations SET enabled=TRUE WHERE id=$1 AND tenant=$2', [row.id, tnt()]);
    await saveSettled(rows);
    await followResources(plan.entries);
    return { plan, ...(await applyPlan(plan, access)), stopped: '' };
}

async function closeAllPorts() {
    const ledger = await readLedger();
    if (!ledger.rows.length && !ledger.created.length) return;
    const rows = settlePending(ledger.rows, await readList('/api/policies', 'policies'));
    if (rows.some((r) => r.unresolved)) throw Object.assign(new Error("NetBird hasn't confirmed the last change yet. Try again in a few minutes."), { status: 409 });
    await saveSettled(rows);
    try {
        for (const r of rows) await removePolicy(r.address, r.policy_id);
        for (const c of ledger.created) await removeCreatedResource({ id: c.resource_id, networkId: c.network_id });
    } catch (e) {
        throw Object.assign(new Error(`Not everything was closed, so the integration was kept. Try again. (${e.message})`), { status: 502 });
    } finally {
        bustNbCaches('policies', 'gref', 'usage');
    }
}

function describeSource(body) {
    const { records, issues } = parseSource(body);
    return {
        records: records.length, addresses: new Set(records.map((r) => r.address)).size, issues,
        sites: [...new Set(records.map((r) => r.site).filter(Boolean))].sort(),
    };
}

module.exports = { initPortSync, previewPortSync, runPortSync, closeAllPorts, describeSource };

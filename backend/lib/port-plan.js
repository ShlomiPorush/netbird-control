const crypto = require('crypto');
const net = require('net');
const { addressesEquivalent } = require('./blocklist');

const WHOLE_ADDRESS = 'all';
const REJECT_REASONS = {
    HOSTNAME: 'The address is a hostname, not an IP address.',
    HOSTNAME_NOT_FOUND: "The hostname doesn't exist in DNS.",
    HOSTNAME_HAS_SEVERAL_ADDRESSES: 'The hostname has several IP addresses.',
    HOSTNAME_IS_PRIVATE: 'The hostname leads to an internal IP address.',
    INVALID_ADDRESS: "The address or port isn't valid.",
};

const UNCONFIRMED = "NetBird didn't confirm the last change to this address. It is checked again on the next sync.";

const refId = (x) => (x && typeof x === 'object' ? x.id : x) || '';
const refIds = (list) => (Array.isArray(list) ? list : []).map(refId).filter(Boolean);
const sorted = (list) => [...new Set(list)].sort();
const sortPorts = (list) => [...new Set(list)].sort((a, b) => (a === WHOLE_ADDRESS ? -1 : b === WHOLE_ADDRESS ? 1 : a - b));
const isTemporaryPolicy = (p) => /^Temporary access #\d+/.test(p.name || '');
const issue = (record, reason) => ({
    id: String(record.id ?? ''), name: String(record.name ?? ''),
    value: String(record.value ?? (record.address ? `${record.address}${record.port === WHOLE_ADDRESS ? '' : `:${record.port}`}` : '')),
    reason,
});
const validPort = (p) => p === WHOLE_ADDRESS || (Number.isInteger(p) && p >= 1 && p <= 65535);

const sourceOrder = (r) => JSON.stringify([r.address, r.id, r.name, r.site, r.port]);

function parseSource(body) {
    if (!body || body.status !== 'OK' || !Array.isArray(body.data)) throw new Error('The source did not return the expected format ({"status":"OK","data":[...]}).');
    const records = [], issues = [];
    for (const raw of body.data) {
        const r = raw && typeof raw === 'object' ? raw : {};
        const record = {
            id: String(r.id ?? ''), name: String(r.name ?? '').trim(), site: String(r.site ?? '').trim(),
            address: String(r.address ?? '').trim(), port: r.port,
        };
        if (net.isIPv4(record.address) && !record.address.startsWith('0.') && validPort(record.port)) records.push(record);
        else issues.push(issue(record, REJECT_REASONS.INVALID_ADDRESS));
    }
    for (const r of Array.isArray(body.rejected) ? body.rejected : []) {
        if (r && typeof r === 'object') issues.push(issue(r, REJECT_REASONS[r.reason] || String(r.reason || REJECT_REASONS.INVALID_ADDRESS)));
    }
    records.sort((a, b) => sourceOrder(a).localeCompare(sourceOrder(b)));
    if (!records.length) throw new Error('The source returned no usable records, so nothing was changed.');
    return { records, issues };
}

function groupByAddress(records, issues) {
    const wanted = new Map();
    for (const r of records) {
        if (!wanted.has(r.address)) wanted.set(r.address, []);
        wanted.get(r.address).push(r);
    }
    for (const [address, list] of wanted) {
        const withPort = list.filter((r) => r.port !== WHOLE_ADDRESS);
        if (!withPort.length || withPort.length === list.length) continue;
        for (const r of list) if (r.port === WHOLE_ADDRESS) issues.push(issue(r, 'The port is missing, and this address also has records with a port.'));
        wanted.set(address, withPort);
    }
    return wanted;
}

function profileAccess(policy, groupId) {
    const rules = (policy && Array.isArray(policy.rules) ? policy.rules : []);
    const rule = rules.length === 1 ? rules[0] : null;
    const sources = sorted(refIds(rule && rule.sources));
    if (!rule || (rule.action || 'accept') !== 'accept' || !sources.length || !refIds(rule.destinations).includes(groupId)) {
        throw new Error("The Access Profile's policy couldn't be read from NetBird or was changed there, so nothing was changed. Check the profile.");
    }
    return { sources, checks: sorted(refIds(policy.source_posture_checks)), enabled: policy.enabled !== false && rule.enabled !== false };
}

function openPorts(policy) {
    if (!policy) return [];
    return sortPorts((policy.rules || []).flatMap((rule) => {
        const single = (rule.ports || []).map(Number);
        const ranges = (rule.port_ranges || []).flatMap((r) => Array.from({ length: r.end - r.start + 1 }, (_, i) => r.start + i));
        return single.length || ranges.length ? [...single, ...ranges] : [WHOLE_ADDRESS];
    }));
}

const targetsResource = (rule, resource) => refId(rule.destinationResource) === resource.id
    || refIds(rule.destinations).some((g) => refIds(resource.groups).includes(g));

function policyUsesResource(policy, resource) {
    return (policy.rules || []).some((rule) => targetsResource(rule, resource) || refId(rule.sourceResource) === resource.id
        || refIds(rule.sources).some((g) => refIds(resource.groups).includes(g)));
}

function alreadyOpen(policies, resource, access) {
    return policies.some((p) => p.enabled !== false && !isTemporaryPolicy(p)
        && refIds(p.source_posture_checks).every((c) => access.checks.includes(c))
        && (p.rules || []).some((rule) => rule.enabled !== false && (rule.action || 'accept') === 'accept' && (rule.protocol || 'all') === 'all'
            && targetsResource(rule, resource) && access.sources.every((s) => refIds(rule.sources).includes(s))));
}

function policyBody({ address, ports, resource, access, ref }) {
    const whole = ports.includes(WHOLE_ADDRESS);
    const name = `Managed Ports - ${address}`;
    return {
        name, enabled: access.enabled, source_posture_checks: access.checks,
        description: `Managed by an integration in NetBird Control. Changes made here are overwritten.${ref ? ` [ref ${ref}]` : ''}`,
        rules: [{
            name, enabled: access.enabled, action: 'accept', bidirectional: false,
            protocol: whole ? 'all' : 'tcp', ports: whole ? [] : ports.map(String),
            sources: access.sources, destinationResource: { id: resource.id, type: resource.type || 'host' },
        }],
    };
}

function policyShape(policy) {
    return JSON.stringify([
        policy.enabled !== false, sorted(refIds(policy.source_posture_checks)),
        (policy.rules || []).map((r) => [
            r.enabled !== false, r.action || 'accept', !!r.bidirectional, r.protocol || 'all',
            sorted((r.ports || []).map(String)), (r.port_ranges || []).map((x) => [x.start, x.end]),
            sorted(refIds(r.sources)), sorted(refIds(r.destinations)), refId(r.destinationResource), refId(r.sourceResource),
        ]),
    ]);
}

const PENDING_GRACE_MS = 5 * 60 * 1000;
function settlePending(rows, policies, now = Date.now()) {
    return rows.map((row) => {
        if (!row.pending_ref) return row;
        const found = policies.filter((p) => String(p.description || '').includes(`[ref ${row.pending_ref}]`));
        if (found.length === 1) return { ...row, policy_id: found[0].id, pending_ref: '', settled: true };
        if (found.length > 1 || now - new Date(row.pending_at).getTime() < PENDING_GRACE_MS) return { ...row, unresolved: true };
        return { ...row, pending_ref: '', settled: true };
    });
}

function followPolicies(rows, policies, inventory) {
    return rows.map((row) => {
        const own = policies.find((p) => p.id === row.policy_id);
        const target = own && inventory.find((r) => r.id === refId((own.rules || [])[0]?.destinationResource));
        if (!target?.networkId || (target.id === row.resource_id && target.networkId === row.network_id)) return row;
        return { ...row, resource_id: target.id, network_id: target.networkId, moved: true };
    });
}

function resourceFor(address, row, inventory) {
    const same = inventory.filter((r) => addressesEquivalent(address, String(r.address || '')));
    const known = row && same.find((r) => r.id === row.resource_id);
    return { resource: known || (same.length === 1 ? same[0] : null), several: !known && same.length > 1 };
}

const serverNames = (list) => sorted(list.map((r) => r.name || r.id).filter(Boolean));

function namesByPort(list) {
    return Object.fromEntries(sortPorts(list.map((r) => r.port)).map((port) => [port, serverNames(list.filter((r) => r.port === port)).join(', ')]));
}

function resourceNamer(inventory) {
    const owners = new Map(inventory.map((r) => [String(r.name || '').toLowerCase(), r.id]));
    return (name, address, owner = address) => {
        const taken = owners.has(name.toLowerCase()) && owners.get(name.toLowerCase()) !== owner;
        const free = taken ? `${name} (${address})` : name;
        owners.set(free.toLowerCase(), owner);
        return free;
    };
}

function planNew(address, list, siteNetworks, networks, linkNetworks) {
    const sites = sorted(list.map((r) => r.site).filter(Boolean));
    if (!sites.length) return { problem: 'This is a new address and the source gave no site for it.' };
    if (sites.length > 1) return { problem: `The records of this address name different sites: ${sites.join(', ')}.` };
    const networkId = siteNetworks[sites[0]];
    if (!networkId) return { problem: `No network is set for the site "${sites[0]}".` };
    if (!networks.has(networkId)) return { problem: `The network set for the site "${sites[0]}" no longer exists.` };
    if (linkNetworks.has(networkId)) return { problem: 'The network set for this site is used by Remote Access launch links.' };
    return { create: { networkId, } };
}

function planPorts({ records, issues: sourceIssues = [], inventory, networks, policies, rows, created, access, siteNetworks, linkNetworks = new Set(), ignoredPolicy = () => false, maxClosePercent = 20, refusedAddresses = new Map() }) {
    const issues = [...sourceIssues];
    const wanted = groupByAddress(records, issues);
    const byId = new Map(policies.map((p) => [p.id, p]));
    const ownIds = new Set(rows.map((r) => r.policy_id).filter(Boolean));
    const others = policies.filter((p) => !ownIds.has(p.id) && !ignoredPolicy(p));
    const rowOf = new Map(rows.map((r) => [r.address, r]));
    const createdIds = new Set(created.map((c) => c.resource_id));
    const freeName = resourceNamer(inventory);
    const entries = [];

    for (const [address, list] of wanted) {
        const row = rowOf.get(address) || null;
        const own = row ? byId.get(row.policy_id) || null : null;
        const ports = sortPorts(list.map((r) => r.port));
        const { resource, several } = resourceFor(address, row, inventory);
        const place = resource && networks.get(resource.networkId);
        const entry = {
            address, ports, open: [], close: [], state: 'unchanged', note: '', policyId: own ? own.id : '',
            resource: resource ? { id: resource.id, name: resource.name || address, type: resource.type, networkId: resource.networkId } : null,
            networkName: place ? place.name : '', servers: list.map((r) => ({ id: r.id, name: r.name, port: r.port })), serverNames: namesByPort(list), rename: '',
        };
        const names = serverNames(list);
        const misplaced = !!own && (!resource || refId((own.rules || [])[0]?.destinationResource) !== resource.id);
        const live = misplaced ? [] : openPorts(own);
        entries.push(entry);
        const block = (reason) => {
            Object.assign(entry, { state: 'blocked', note: reason, removePolicy: misplaced, misplaced, close: misplaced ? openPorts(own) : [] });
            for (const r of list) issues.push(issue(r, reason));
        };
        if (row && row.unresolved) { block(UNCONFIRMED); entry.removePolicy = false; entry.close = []; continue; }
        if (several) { block('This address exists more than once in NetBird.'); continue; }
        if (resource && linkNetworks.has(resource.networkId)) { block('This address is in a network used by Remote Access launch links.'); continue; }
        if (!resource) {
            const next = planNew(address, list, siteNetworks, networks, linkNetworks);
            const problem = next.problem || refusedAddresses.get(address);
            if (problem) { block(problem); continue; }
            entry.create = { ...next.create, name: freeName(names.length === 1 ? names[0] : address, address) };
            entry.networkName = networks.get(next.create.networkId).name;
        }
        if (resource && createdIds.has(resource.id) && names.length === 1) {
            const name = freeName(names[0], address, resource.id);
            if (name !== resource.name) entry.rename = name;
        }
        if (resource && !own && alreadyOpen(others, resource, access)) { entry.state = 'alreadyOpen'; continue; }
        if (resource && ports.includes(WHOLE_ADDRESS) && !live.includes(WHOLE_ADDRESS)
            && others.some((p) => !isTemporaryPolicy(p) && (p.rules || []).some((rule) => targetsResource(rule, resource)))) {
            block('The port is missing, and this address already has a policy that was added by hand.');
            continue;
        }
        if (resource && resource.enabled === false) issues.push({ id: '', name: entry.resource.name, value: address, reason: 'The resource is turned off in NetBird, so its open ports have no effect.' });
        entry.open = ports.filter((p) => !live.includes(p));
        entry.close = ports.includes(WHOLE_ADDRESS) ? [] : live.filter((p) => !ports.includes(p));
        const differs = !own || !resource || policyShape(own) !== policyShape(policyBody({ address, ports, resource, access }));
        if (differs) Object.assign(entry, { state: 'change', writePolicy: true, misplacedPolicyId: misplaced ? own.id : '' });
    }

    for (const row of rows) {
        if (wanted.has(row.address)) continue;
        const own = byId.get(row.policy_id) || null;
        const resource = inventory.find((r) => r.id === row.resource_id) || null;
        if (row.unresolved) issues.push({ id: '', name: resource ? resource.name || '' : '', value: row.address, reason: UNCONFIRMED });
        entries.push({
            address: row.address, ports: [], open: [], close: row.unresolved ? [] : openPorts(own), servers: [], policyId: own ? own.id : '',
            state: row.unresolved ? 'blocked' : 'change', removePolicy: !row.unresolved,
            note: row.unresolved ? UNCONFIRMED : '',
            resource: resource ? { id: resource.id, name: resource.name || row.address, networkId: resource.networkId } : null,
            networkName: resource && networks.has(resource.networkId) ? networks.get(resource.networkId).name : '',
        });
    }

    const removeResources = created.flatMap((c) => {
        const resource = inventory.find((r) => r.id === c.resource_id);
        if (!resource) return [{ id: c.resource_id, networkId: c.network_id, address: c.address, gone: true }];
        const stillWanted = [...wanted.keys()].some((a) => addressesEquivalent(a, String(resource.address || '')));
        const pending = rows.some((r) => r.unresolved && r.resource_id === c.resource_id);
        if (stillWanted || pending || others.some((p) => policyUsesResource(p, resource))) return [];
        return [{ id: resource.id, networkId: resource.networkId, name: resource.name, address: resource.address, gone: false }];
    });

    const openUnits = rows.reduce((n, r) => n + openPorts(byId.get(r.policy_id)).length, 0);
    const closeUnits = entries.reduce((n, e) => n + (e.misplaced ? 0 : e.close.length), 0);
    return {
        entries, issues, removeResources,
        alreadyOpen: entries.filter((e) => e.state === 'alreadyOpen').reduce((n, e) => n + e.ports.length, 0),
        overLimit: closeUnits * 100 > openUnits * maxClosePercent, closeUnits, openUnits,
    };
}

function planId(plan, access) {
    const changes = plan.entries.filter((e) => e.writePolicy || e.removePolicy || e.rename)
        .map((e) => [e.address, e.ports, e.open, e.close, !!e.writePolicy, !!e.removePolicy, e.resource ? e.resource.id : '', e.create ? [e.create.networkId, e.create.name] : '', e.rename]);
    return crypto.createHash('sha256').update(JSON.stringify([changes, plan.removeResources.filter((r) => !r.gone).map((r) => r.id).sort(), access])).digest('hex');
}

module.exports = { WHOLE_ADDRESS, parseSource, planPorts, planId, profileAccess, settlePending, followPolicies, policyBody, policyUsesResource };

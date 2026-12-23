const crypto = require('crypto');
const net = require('net');
const { addressesEquivalent } = require('./blocklist');

const WHOLE_ADDRESS = 'all';
const UNCONFIRMED = "NetBird didn't confirm the last change to this address. It is checked again on the next sync.";

const refId = (x) => (x && typeof x === 'object' ? x.id : x) || '';
const refIds = (list) => (Array.isArray(list) ? list : []).map(refId).filter(Boolean);
const sorted = (list) => [...new Set(list)].sort();
const sortPorts = (list) => [...new Set(list)].sort((a, b) => (a === WHOLE_ADDRESS ? -1 : b === WHOLE_ADDRESS ? 1 : a - b));
const isTemporaryPolicy = (p) => /^Temporary access #\d+/.test(p.name || '');
const issue = (record, reason) => ({
    id: record.id, name: record.name, reason,
    value: record.port === WHOLE_ADDRESS || record.port === '' ? record.address : `${record.address}:${record.port}`,
});
const text = (v) => (typeof v === 'object' ? '' : String(v ?? '').trim());

function readPort(raw) {
    const port = text(raw);
    if (port.toLowerCase() === WHOLE_ADDRESS) return WHOLE_ADDRESS;
    return /^\d{1,5}$/.test(port) ? Number(port) : port;
}

function recordProblem({ address, port }) {
    if (!address) return 'The address is missing.';
    if (/[a-z]/i.test(address) && !address.includes(':')) return 'The address is a hostname, not an IP address.';
    if (!net.isIPv4(address) || address.startsWith('0.')) return "The address isn't a valid IPv4 address.";
    if (port === '') return 'The port is missing.';
    if (port !== WHOLE_ADDRESS && !(Number.isInteger(port) && port >= 1 && port <= 65535)) return "The port isn't valid.";
    return '';
}

const sourceOrder = (r) => JSON.stringify([r.address, r.id, r.name, r.site, r.port]);

function parseRecords(items) {
    const records = [], issues = [];
    for (const item of items) {
        const record = { id: text(item.id), name: text(item.name), site: text(item.site), address: text(item.address), port: readPort(item.port) };
        const problem = recordProblem(record);
        if (problem) issues.push(issue(record, problem));
        else records.push(record);
    }
    records.sort((a, b) => sourceOrder(a).localeCompare(sourceOrder(b)));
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

const canKeepOpen = (rule) => (rule.action || 'accept') === 'accept' && ((rule.protocol || 'all') === 'all'
    || (rule.protocol === 'tcp' && [rule.ports, rule.port_ranges].some((list) => list && list.length)));

function keepOpenPorts(wanted, rows, policiesById, inventory) {
    for (const row of rows) {
        const own = policiesById.get(row.policy_id);
        if (!own || !resourceFor(row.address, row, inventory).resource) continue;
        const names = row.server_names || {};
        const list = wanted.get(row.address) || [];
        const kept = openPorts({ rules: (own.rules || []).filter(canKeepOpen) })
            .filter((port) => port in names && !list.some((r) => r.port === port))
            .map((port) => ({ id: '', name: names[port], site: '', address: row.address, port, kept: true }));
        if (kept.length) wanted.set(row.address, [...list, ...kept]);
    }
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

function policyBody({ address, ports, resource, access, description = '' }) {
    const whole = ports.includes(WHOLE_ADDRESS);
    const name = `Managed Ports - ${address}`;
    return {
        name, description, enabled: access.enabled, source_posture_checks: access.checks,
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

const policyFingerprint = (policy) => crypto.createHash('sha256').update(JSON.stringify([policy.name, policyShape(policy)])).digest('hex');

const PENDING_GRACE_MS = 5 * 60 * 1000;
function settlePending(rows, policies, { now = Date.now() } = {}) {
    const ownIds = new Set(rows.map((r) => r.policy_id).filter(Boolean));
    return rows.map((row) => {
        if (!row.pending_ref) return row;
        const found = policies.filter((p) => !ownIds.has(p.id) && policyFingerprint(p) === row.pending_ref);
        if (found.length === 1) {
            ownIds.add(found[0].id);
            return { ...row, policy_id: found[0].id, pending_ref: '', settled: true };
        }
        if (found.length > 1 || now - new Date(row.pending_at).getTime() < PENDING_GRACE_MS) return { ...row, unresolved: true };
        return { ...row, pending_ref: '', settled: true };
    });
}

function followPolicies(rows, policies, inventory) {
    return rows.map((row) => {
        const own = policies.find((p) => p.id === row.policy_id);
        const targetId = own && refId((own.rules || [])[0]?.destinationResource);
        if (!targetId || targetId === row.resource_id || !inventory.some((r) => r.id === targetId)) return row;
        return { ...row, resource_id: targetId, moved: true };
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

function networkForNew(list, { bySite, siteNetworks, networkId }) {
    if (!bySite) return networkId ? { networkId } : { problem: 'This is a new address and no network is set for new addresses.' };
    const sites = sorted(list.map((r) => r.site).filter(Boolean));
    if (!sites.length) return { problem: 'This is a new address and the source gave no site for it.' };
    if (sites.length > 1) return { problem: `The records of this address name different sites: ${sites.join(', ')}.` };
    const siteNetwork = siteNetworks[sites[0]];
    return siteNetwork ? { networkId: siteNetwork } : { problem: `No network is set for the site "${sites[0]}".` };
}

function planNew(list, target, networks, linkNetworks) {
    const { networkId, problem } = networkForNew(list, target);
    if (problem) return { problem };
    if (!networks.has(networkId)) return { problem: 'The network set for this new address no longer exists.' };
    if (linkNetworks.has(networkId)) return { problem: 'The network set for this new address is used by Remote Access launch links.' };
    return { create: { networkId } };
}

function planPorts({ records, issues: sourceIssues = [], inventory, networks, policies, rows, otherRows = [], addressesIds = [], created, access, target, keepOpen = false, linkNetworks = new Set(), ignoredPolicy = () => false, maxClosePercent = 20, refusedAddresses = new Map() }) {
    const issues = [...sourceIssues];
    const wanted = groupByAddress(records, issues);
    const byId = new Map(policies.map((p) => [p.id, p]));
    if (keepOpen) keepOpenPorts(wanted, rows, byId, inventory);
    const ownIds = new Set(rows.map((r) => r.policy_id).filter(Boolean));
    const otherIntegrationIds = new Set(otherRows.map((r) => r.policy_id));
    const sharedIds = new Set([...otherRows.map((r) => r.resource_id), ...addressesIds]);
    const notOwn = policies.filter((p) => !ownIds.has(p.id) && !ignoredPolicy(p));
    const others = notOwn.filter((p) => !otherIntegrationIds.has(p.id));
    const rowOf = new Map(rows.map((r) => [r.address, r]));
    const createdIds = new Set(created.map((c) => c.resource_id));
    const freeName = resourceNamer(inventory);
    const entries = [];

    for (const [address, list] of wanted) {
        const row = rowOf.get(address) || null;
        const own = row ? byId.get(row.policy_id) || null : null;
        const listed = sortPorts(list.map((r) => r.port));
        const ports = listed.includes(WHOLE_ADDRESS) ? [WHOLE_ADDRESS] : listed;
        const { resource, several } = resourceFor(address, row, inventory);
        const place = resource && networks.get(resource.networkId);
        const entry = {
            address, ports, open: [], close: [], state: 'unchanged', note: '', policyId: own ? own.id : '',
            resource: resource ? { id: resource.id, name: resource.name || address, type: resource.type, networkId: resource.networkId } : null,
            networkName: place ? place.name : '', servers: list.map((r) => ({ id: r.id, name: r.name, port: r.port })), serverNames: namesByPort(list), rename: '',
        };
        const names = serverNames(list.filter((r) => !r.kept));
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
            const next = planNew(list, target, networks, linkNetworks);
            const problem = next.problem || refusedAddresses.get(address);
            if (problem) { block(problem); continue; }
            entry.create = { ...next.create, name: freeName(names.length === 1 ? names[0] : address, address) };
            entry.networkName = networks.get(next.create.networkId).name;
        }
        if (resource && createdIds.has(resource.id) && !sharedIds.has(resource.id) && names.length === 1) {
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
        if (stillWanted || pending || sharedIds.has(c.resource_id) || notOwn.some((p) => policyUsesResource(p, resource))) return [];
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

module.exports = { WHOLE_ADDRESS, parseRecords, policyFingerprint, planPorts, planId, profileAccess, settlePending, followPolicies, policyBody, policyUsesResource };

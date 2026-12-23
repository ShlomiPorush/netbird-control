const TARGET_TYPES = ['network', 'resource', 'profile'];
const SWITCHES = ['networks', 'ranges', 'profiles'];

const listOf = (v) => (v == null ? [] : v);
const targetKey = (t) => `${t.type}:${t.id}`;

function buildInventory(networks, resources) {
    const readable = Array.isArray(networks) && Array.isArray(resources)
        && resources.every((r) => r && r.id && Array.isArray(listOf(r.groups)))
        && networks.every((n) => n && n.id && Array.isArray(listOf(n.resources)));
    if (!readable) return null;
    const netOfResource = new Map();
    for (const n of networks) for (const rid of listOf(n.resources)) netOfResource.set(String(rid), String(n.id));
    const typeOfResource = new Map(resources.map((r) => [String(r.id), String(r.type || '')]));
    if (typeOfResource.size !== netOfResource.size || ![...typeOfResource.keys()].every((id) => netOfResource.has(id))) return null;
    const groupsKnown = resources.every((r) => Array.isArray(r.groups)) || resources.some((r) => Array.isArray(r.groups) && r.groups.length);
    const resourcesOfGroup = new Map();
    for (const r of resources) {
        for (const g of listOf(r.groups)) {
            const gid = String((g && g.id) || g || '');
            if (!gid) continue;
            if (!resourcesOfGroup.has(gid)) resourcesOfGroup.set(gid, []);
            resourcesOfGroup.get(gid).push(String(r.id));
        }
    }
    return { networkIds: new Set(networks.map((n) => String(n.id))), netOfResource, typeOfResource, resourcesOfGroup: groupsKnown ? resourcesOfGroup : null };
}

function blockedCoverage(blocked, inventory, target) {
    const id = String(target.id);
    if (!blocked.length) return '';
    if (blocked.some((b) => b.type === target.type && b.id === id)) return 'blocked';
    if (!TARGET_TYPES.includes(target.type)) return '';
    if (!inventory) return 'unknown';
    const { networkIds, netOfResource, resourcesOfGroup } = inventory;
    const resources = new Set(blocked.filter((b) => b.type === 'resource').map((b) => b.id));
    const networks = new Set(blocked.filter((b) => b.type === 'network').map((b) => b.id));
    const reaches = (rid) => resources.has(rid) || networks.has(netOfResource.get(rid));
    if (target.type === 'resource') {
        if (!netOfResource.has(id)) return 'unknown';
        return reaches(id) ? 'blocked' : '';
    }
    if (target.type === 'network') {
        if (!networkIds.has(id)) return 'unknown';
        return [...netOfResource].some(([rid, nid]) => nid === id && resources.has(rid)) ? 'blocked' : '';
    }
    if (!target.groupId || !resourcesOfGroup) return 'unknown';
    return (resourcesOfGroup.get(String(target.groupId)) || []).some(reaches) ? 'blocked' : '';
}

function normBlocked(list) {
    const byKey = new Map();
    for (const t of Array.isArray(list) ? list : []) {
        if (!t || !TARGET_TYPES.includes(t.type) || !String(t.id || '').trim()) continue;
        const target = { type: t.type, id: String(t.id).trim(), name: String(t.name || '').trim() };
        byKey.set(targetKey(target), target);
    }
    return [...byKey.values()];
}

function parseRequestLimits(value) {
    const stored = value ? JSON.parse(value) : {};
    return { ...Object.fromEntries(SWITCHES.map((k) => [k, stored[k] !== false])), blocked: normBlocked(stored.blocked) };
}

function changeRequestLimits(limits, { block, unblock, ...change }) {
    const removed = new Set(normBlocked(unblock).map(targetKey));
    return {
        ...Object.fromEntries(SWITCHES.map((k) => [k, typeof change[k] === 'boolean' ? change[k] : limits[k]])),
        blocked: normBlocked([...limits.blocked.filter((t) => !removed.has(targetKey(t))), ...normBlocked(block)]),
    };
}

const needsInventory = (limits) => !limits.ranges || limits.blocked.length > 0;

function requestLimitOf(limits, inventory, target) {
    if (target.type === 'network' && !limits.networks) return 'blocked';
    if (target.type === 'profile' && !limits.profiles) return 'blocked';
    const coverage = blockedCoverage(limits.blocked, inventory, target);
    if (coverage !== 'blocked' && target.type === 'resource' && !limits.ranges) {
        const type = inventory && inventory.typeOfResource.get(String(target.id));
        if (!type) return 'unknown';
        if (type === 'subnet') return 'blocked';
    }
    return coverage;
}

function requestLimitMessage(limits, inventory, targets) {
    const found = targets.map((t) => ({ name: t.name || t.id, limit: requestLimitOf(limits, inventory, t) }));
    const blocked = [...new Set(found.filter((f) => f.limit === 'blocked').map((f) => `"${f.name}"`))];
    if (blocked.length) return `${blocked.join(', ')} can't be requested. Search for the server you need, or ask an administrator.`;
    if (found.some((f) => f.limit === 'unknown')) return "Couldn't check in NetBird whether this can be requested. Try again in a minute.";
    return '';
}

module.exports = { buildInventory, blockedCoverage, parseRequestLimits, changeRequestLimits, needsInventory, requestLimitOf, requestLimitMessage };

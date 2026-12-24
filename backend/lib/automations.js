const crypto = require('crypto');
const { pool } = require('./core');
const { tryLock, LOCK_BUSY } = require('./locks');
const { httpJson } = require('./http');
const { netbirdApiConfigured, currentTenantAccount, netbirdReq } = require('./netbird');
const { getBlocklist, addressBlockedForNetwork, addressesOverlap, addressesEquivalent, addressIdentity, isOffAt, isOnAt } = require('./blocklist');
const { domainLookup, otherNetworkConflict } = require('./address-dns');
const { nbListBody } = require('./pure');
const { initPortSync, previewPortSync, runPortSync, closeIntegrationPorts, keepIntegrationPorts, staleReview, SYNC_BUSY, syncBusy, oneSyncAtATime, readPortPolicies, moveLedgerToIntegrations, assertLedgerReady } = require('./port-sync');
const { parseRecords, followPolicies } = require('./port-plan');

// DB scope of the current context: '' = main account, else the active tenant. Every automations
// table carries a `tenant` column; each query filters on tnt() so a tenant's automations, their
// managed-resource ledger and run history can never surface under - or be mutated by - another.
const tnt = () => currentTenantAccount() || '';
const lower = (v) => String(v || '').toLowerCase();

let listAccessProfiles, addResourceGroups, removeResourceGroups, setResourceEnabled, updateResource, createClientResource, deleteResource, recordAudit, getDupAllowedNetworkIds, getCrossAllowedNetworkIds, readResourceInventory, assertProfilesExist, resourceGoneConfirmed, isLinkNetwork, readResourceUses, isResourceUsed, resourceInUse;
function initAutomations(deps) {
    ({ listAccessProfiles, addResourceGroups, removeResourceGroups, setResourceEnabled, updateResource, createClientResource, deleteResource, recordAudit, getDupAllowedNetworkIds, getCrossAllowedNetworkIds, readResourceInventory, assertProfilesExist, resourceGoneConfirmed, isLinkNetwork, readResourceUses, isResourceUsed, resourceInUse } = deps);
    initPortSync(deps);
}

// Its imports would all be refused in the network Remote Access launch links use.
async function refuseLinkNetworkTarget(networkId) {
    if (networkId && await isLinkNetwork(networkId)) {
        const e = new Error("This network is used by Remote Access launch links, so an automation can't add servers to it. Choose another network.");
        e.status = 400; e.code = 'NETWORK_MANAGED';
        throw e;
    }
}

function findAdoptable(address, resources, ownResourceIds) {
    const free = resources.filter((r) => r.address && !ownResourceIds.has(r.id));
    const isExact = (r) => String(r.address) === address;
    for (const matches of [isOnAt, isOffAt]) {
        const found = free.filter((r) => matches(r, address));
        if (found.length) return found.find(isExact) || found[0];
    }
    return null;
}

const groupIdsOf = (res) => (res.groups || []).map((g) => (g && g.id) || g);

function missingGroups(res, wantGroupIds) {
    const have = groupIdsOf(res);
    return wantGroupIds.filter((g) => !have.includes(g));
}

function ledgerRowOff(own, live) {
    if (own.status === 'disabled') return true;
    return own.status === 'adopted-disabled' && !(live && live.enabled !== false);
}

// ─── Automations: external HTTP source → auto-provisioned NetBird resources ───

// Walk a dot-path (e.g. "data.results") into a parsed JSON object; empty = the object itself.
function dig(obj, path) {
    if (!path) return obj;
    return String(path).split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

const isPorts = (row) => !!row && row.kind === 'ports';
const badConfig = (message) => Object.assign(new Error(message), { status: 400 });

function normalizeSiteNetworks(raw) {
    const entries = raw && typeof raw === 'object' && !Array.isArray(raw) ? Object.entries(raw) : [];
    return Object.fromEntries(entries.map(([site, id]) => [site.trim(), String(id || '').trim()]).filter(([site, id]) => site && id));
}

function assertLimit(c) {
    if (!Number.isInteger(c.maxClosePercent) || c.maxClosePercent < 1 || c.maxClosePercent > 100) throw badConfig('Set the removal limit to a whole number from 1 to 100.');
    if (!Number.isInteger(c.waitMinutes) || c.waitMinutes < 1) throw badConfig('Set the wait for another sync to a whole number of minutes, 1 or more.');
}

function portsConfig(c) {
    const siteField = c.sourceFormat === 'text' ? '' : c.siteField;
    return {
        ...c, siteField,
        networkId: siteField ? '' : c.networkId,
        siteNetworks: siteField ? c.siteNetworks : {},
        removalMode: c.removalMode === 'none' ? 'none' : 'disable',
    };
}

async function assertPortsCfg(c) {
    assertLimit(c);
    if (c.sourceFormat !== 'text' && !(c.addressField && c.portField)) throw badConfig('Set the address field and the port field.');
    if (c.profileIds.length !== 1) throw badConfig('Choose the Access Profile whose people get the ports.');
    const profile = (await listAccessProfiles()).find((p) => p.id === c.profileIds[0]);
    if (!profile || !profile.shared) throw badConfig('Choose a shared Access Profile.');
    for (const id of new Set([c.networkId, ...Object.values(c.siteNetworks)])) await refuseLinkNetworkTarget(id);
}

async function assertAddressesCfg(c) {
    assertLimit(c);
    await refuseLinkNetworkTarget(c.networkId);
    await assertProfilesExist(c.profileIds);
}

function normalizeAutomationCfg(cfg) {
    const c = cfg || {};
    const kind = c.kind === 'ports' ? 'ports' : 'addresses';
    const authType = ['none', 'bearer', 'header'].includes(c.authType) ? c.authType : 'none';
    const removalMode = ['disable', 'none', 'delete'].includes(c.removalMode) ? c.removalMode : 'disable';
    let iv = parseInt(c.intervalMinutes, 10); if (!Number.isFinite(iv) || iv < 0) iv = 0;
    return {
        kind,
        siteNetworks: normalizeSiteNetworks(c.siteNetworks),
        maxClosePercent: c.maxClosePercent === undefined ? 20 : Number(c.maxClosePercent),
        name: String(c.name || '').trim(),
        enabled: c.enabled !== false,
        endpointUrl: String(c.endpointUrl || '').trim(),
        authType, authHeader: String(c.authHeader || '').trim(),
        secret: c.secret,
        sourceFormat: c.sourceFormat === 'text' ? 'text' : 'json',
        namePrefix: String(c.namePrefix || ''),
        itemsPath: String(c.itemsPath || '').trim(),
        addressField: String(c.addressField || '').trim(),
        nameField: String(c.nameField || '').trim(),
        descriptionField: String(c.descriptionField || '').trim(),
        portField: String(c.portField || '').trim(),
        siteField: String(c.siteField || '').trim(),
        networkId: String(c.networkId || '').trim(),
        profileIds: Array.isArray(c.profileIds) ? c.profileIds.map(Number).filter(n => Number.isInteger(n)) : [],
        intervalMinutes: iv, waitMinutes: c.waitMinutes === undefined ? 1 : Number(c.waitMinutes),
        removalMode,
    };
}

function automationToApi(row) {
    const mapping = mappingOf(row);
    return {
        id: row.id, kind: isPorts(row) ? 'ports' : 'addresses', name: row.name, enabled: row.enabled !== false,
        endpointUrl: row.endpoint_url || '', authType: row.auth_type || 'none', authHeader: row.auth_header || '',
        hasSecret: !!row.auth_secret,
        sourceFormat: row.source_format === 'text' ? 'text' : 'json',
        namePrefix: row.name_prefix || '',
        itemsPath: mapping.itemsPath || '', addressField: mapping.addressField || '', nameField: mapping.nameField || '',
        descriptionField: mapping.descriptionField || '',
        portField: mapping.portField || '', siteField: mapping.siteField || '',
        networkId: row.network_id || '', profileIds: Array.isArray(row.profile_ids) ? row.profile_ids : [],
        intervalMinutes: row.interval_minutes == null ? 60 : row.interval_minutes, removalMode: row.removal_mode || 'disable',
        siteNetworks: row.site_networks || {}, maxClosePercent: row.max_close_percent ?? 20, waitMinutes: row.wait_minutes,
        lastRunAt: row.last_run_at, lastStatus: row.last_status || '', lastError: row.last_error || '',
    };
}

async function getAutomationRow(id) {
    const r = await pool.query('SELECT * FROM automations WHERE id = $1 AND tenant = $2', [id, tnt()]);
    return r.rows[0] || null;
}

async function listAutomations() {
    const r = await pool.query('SELECT * FROM automations WHERE tenant = $1 ORDER BY name', [tnt()]);
    return r.rows.map(automationToApi);
}

function mappingOf(row) {
    if (isPorts(row)) return row.port_mapping;
    return {
        itemsPath: row.items_path, nameField: row.name_field,
        addressField: row.address_field, descriptionField: row.description_field,
    };
}

function mappingColumns(c) {
    if (!isPorts(c)) {
        return { items_path: c.itemsPath, address_field: c.addressField, name_field: c.nameField, description_field: c.descriptionField };
    }
    const { itemsPath, nameField, addressField, portField, siteField } = c;
    return { port_mapping: { itemsPath, nameField, addressField, portField, siteField }, site_networks: c.siteNetworks };
}

function settingColumns(c) {
    const secret = String(c.secret || '').trim();
    return {
        name: c.name, endpoint_url: c.endpointUrl, auth_type: c.authType, auth_header: c.authHeader, ...(secret && { auth_secret: secret }),
        source_format: c.sourceFormat, name_prefix: c.namePrefix, ...mappingColumns(c),
        network_id: c.networkId, profile_ids: c.profileIds, interval_minutes: c.intervalMinutes,
        removal_mode: c.removalMode, max_close_percent: c.maxClosePercent, wait_minutes: c.waitMinutes,
    };
}

const sqlValues = (columns) => Object.values(columns).map((v) => (v && typeof v === 'object' ? JSON.stringify(v) : v));

async function insertAutomation(columns) {
    const names = Object.keys(columns);
    const r = await pool.query(`INSERT INTO automations (${names.join(', ')}) VALUES (${names.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id`, sqlValues(columns));
    return { id: r.rows[0].id };
}

async function createAutomation(cfg) {
    const c = normalizeAutomationCfg(cfg);
    if (!isPorts(c)) {
        await assertAddressesCfg(c);
        return insertAutomation({ ...settingColumns(c), enabled: c.enabled, updates_approved: true, tenant: tnt() });
    }
    const ports = portsConfig(c);
    await assertPortsCfg(ports);
    await assertLedgerReady();
    return insertAutomation({ ...settingColumns(ports), kind: 'ports', enabled: false, tenant: tnt() });
}

async function whenNotSyncing(id, change) {
    const out = await tryLock('automation', [tnt(), String(id)], change);
    if (out === LOCK_BUSY) throw syncBusy();
    return out;
}

async function updateAutomation(id, cfg) {
    const ports = isPorts(await getAutomationRow(id));
    const c = normalizeAutomationCfg({ ...cfg, kind: ports ? 'ports' : 'addresses' });
    const stored = ports ? portsConfig(c) : c;
    await (ports ? assertPortsCfg : assertAddressesCfg)(stored);
    const columns = settingColumns(stored);
    const sets = Object.keys(columns).map((name, i) => `${name}=$${i + 4}`);
    await whenNotSyncing(id, () => pool.query(
        `UPDATE automations SET enabled=${ports ? '(enabled AND $3)' : '$3'}, ${sets.join(', ')} WHERE id=$1 AND tenant=$2`,
        [id, tnt(), stored.enabled, ...sqlValues(columns)]));
}

const DELETE_CHOICES = {
    keep: (row) => isPorts(row) && keepIntegrationPorts(row),
    delete: (row) => (isPorts(row) ? closeIntegrationPorts(row) : deleteOwnedResources(row)),
};

async function deleteAutomation(id, choice) {
    if (!Object.hasOwn(DELETE_CHOICES, choice)) throw badConfig('Choose whether to keep or delete what the integration manages.');
    await whenNotSyncing(id, async () => {
        const row = await getAutomationRow(id);
        if (!row) return;
        await assertLedgerReady();
        await pool.query('UPDATE automations SET enabled=FALSE WHERE id=$1 AND tenant=$2', [id, tnt()]);
        try {
            await DELETE_CHOICES[choice](row);
            await deleteAutomationRows(id);
        } catch (e) {
            throw Object.assign(new Error(`The integration was turned off but not deleted. Delete it again in a few minutes. (${e.message})`), { status: e.status || 502 });
        }
    });
}

async function readOwned(row) {
    const inventory = await readResourceInventory();
    const [managed, groups] = await Promise.all([readManaged(row, inventory), getProfileGroupIds(row.profile_ids)]);
    return { managed, groups, own: { automationId: row.id, groupIds: groups } };
}

async function countDeletableResources(id) {
    const row = await getAutomationRow(id);
    if (!row) throw Object.assign(new Error('automation not found'), { status: 404 });
    await assertLedgerReady();
    const [{ managed, own }, uses] = await Promise.all([readOwned(row), readResourceUses()]);
    const live = managed.rows.map((r) => managed.live.get(r.resource_id)).filter(Boolean);
    return { resources: live.filter((res) => !isResourceUsed(res, uses, own)).length };
}

const deleteOwnedResources = (row) => oneSyncAtATime(row, async () => {
    const { managed, groups, own } = await readOwned(row);
    await savePendingCreates(row.id, managed);
    const keepers = activeManagers(await readOtherManagers(row.id));
    for (const r of managed.rows) {
        if (!r.deleted && !managed.live.has(r.resource_id)) throw new Error(`${r.address}: ${UNCONFIRMED}`);
        if (!r.deleted && await resourceInUse(r.network_id, r.resource_id, own)) {
            await removeResourceGroups(r.network_id, r.resource_id, await groupsToDetach(groups, r, managed.live, keepers));
        } else if (!r.deleted) await deleteResource(r.network_id, r.resource_id);
        await dropOwned(row.id, r.external_key);
    }
});

async function deleteAutomationRows(id) {
    await pool.query('DELETE FROM automation_pending_creates WHERE automation_id=$1 AND tenant=$2', [id, tnt()]);
    await pool.query('DELETE FROM automation_resources WHERE automation_id=$1 AND tenant=$2', [id, tnt()]);
    await pool.query('DELETE FROM automation_runs WHERE automation_id=$1 AND tenant=$2', [id, tnt()]);
    await pool.query('DELETE FROM automations WHERE id=$1 AND tenant=$2', [id, tnt()]);
}

async function getAutomationRuns(id, limit = 20) {
    const r = await pool.query('SELECT * FROM automation_runs WHERE automation_id=$1 AND tenant=$3 ORDER BY started_at DESC LIMIT $2', [id, limit, tnt()]);
    return r.rows.map(x => ({
        id: x.id, startedAt: x.started_at, finishedAt: x.finished_at, status: x.status || '', trigger: x.trigger || '',
        created: x.created || 0, updated: x.updated || 0, adopted: x.adopted || 0, disabled: x.disabled || 0, skipped: x.skipped || 0, conflicts: x.conflicts || 0, blocked: x.blocked || 0, failed: x.failed || 0, error: x.error || '',
        errors: Array.isArray(x.errors) ? x.errors : [],
    }));
}

// Map our Access Profile ids → their NetBird group ids (shared profiles only).
async function getProfileGroupIds(ids) {
    const want = new Set((ids || []).map(Number));
    if (!want.size) return [];
    const profiles = await listAccessProfiles();
    return profiles.filter(p => want.has(p.id) && p.shared && p.groupId).map(p => p.groupId);
}

function automationAuthHeaders(row) {
    const h = {};
    const secret = row.auth_secret || '';
    if (row.auth_type === 'bearer' && secret) h['Authorization'] = `Bearer ${secret}`;
    else if (row.auth_type === 'header' && row.auth_header && secret) h[row.auth_header] = secret;
    return h;
}

function parseTextLines(raw) {
    return String(raw || '').split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#'));
}

function sourceError(stage, message, details = {}) {
    return Object.assign(new Error(message), { report: { ok: false, stage, error: message, ...details } });
}

async function readSource(row) {
    if (!row.endpoint_url) throw sourceError('request', 'no endpoint URL configured');
    const resp = await httpJson('GET', row.endpoint_url, { headers: automationAuthHeaders(row) });
    if (!resp || resp.status === 0) throw sourceError('request', (resp && resp.error) || 'request failed');
    const answer = { httpStatus: resp.status, rawSnippet: String(resp.raw || '').slice(0, 600) };
    if (resp.status >= 300) throw sourceError('request', `HTTP ${resp.status}${resp.status === 401 || resp.status === 403 ? ' - check the secret' : ''}`, answer);
    if (row.source_format === 'text') return { ...answer, items: parseTextLines(resp.raw), availableFields: [] };
    if (resp.body == null) throw sourceError('parse', 'response is not valid JSON', answer);
    const { itemsPath } = mappingOf(row);
    const items = dig(resp.body, itemsPath);
    if (!Array.isArray(items)) {
        const availableFields = typeof resp.body === 'object' && !Array.isArray(resp.body) ? Object.keys(resp.body).slice(0, 40) : [];
        throw sourceError('items', itemsPath ? `path "${itemsPath}" is not an array` : 'response is not a JSON array - set an items path', { ...answer, availableFields });
    }
    return { ...answer, items, availableFields: items[0] && typeof items[0] === 'object' ? Object.keys(items[0]).slice(0, 40) : [] };
}

function splitTextLine(line) {
    const [, value, name] = /^([^\s,]*)[\s,]*(.*)$/.exec(String(line || '').trim());
    return { value, name };
}

function mapPortItem(row, item) {
    if (row.source_format === 'text') {
        const { value, name } = splitTextLine(item);
        const colon = value.lastIndexOf(':');
        const [address, port] = colon === -1 ? [value, ''] : [value.slice(0, colon), value.slice(colon + 1)];
        return { name: `${row.name_prefix || ''}${name || address}`, site: '', address, port };
    }
    const field = (name) => (name ? dig(item, name) : undefined) ?? '';
    const m = mappingOf(row);
    return { name: field(m.nameField), site: field(m.siteField), address: field(m.addressField), port: field(m.portField) };
}

async function readPortSource(row) {
    const { items, ...answer } = await readSource(row);
    const source = parseRecords(items.map((item) => mapPortItem(row, item)));
    if (!source.records.length) throw sourceError('map', 'The source returned no usable records, so nothing was changed.', { ...answer, issues: source.issues });
    return { ...answer, ...source };
}

async function testPortSource(row) {
    const { records, issues, availableFields } = await readPortSource(row);
    return {
        ok: true, availableFields, issues, records: records.length,
        addresses: new Set(records.map((r) => r.address)).size,
        sites: [...new Set(records.map((r) => r.site).filter(Boolean))].sort(),
    };
}

function mapAutomationItem(row, item) {
    if (row.source_format === 'text') {
        const { value: address, name } = splitTextLine(item);
        const prefix = row.name_prefix || '';
        return { key: addressIdentity(address), address, sourceName: name && prefix + name, name: prefix + (name || address), description: '' };
    }
    const address = String(dig(item, row.address_field) ?? '').trim();
    const sourceName = row.name_field ? String(dig(item, row.name_field) ?? '').trim() : '';
    const description = row.description_field ? String(dig(item, row.description_field) ?? '').trim() : '';
    return { key: addressIdentity(address), address, sourceName, name: sourceName || address, description };
}

// Basic address sanity check (NetBird is the final arbiter; this flags obvious problems).
function addressIssue(addr) {
    const s = String(addr || '').trim();
    if (!s) return 'empty address';
    if (/\s/.test(s)) return 'contains whitespace';
    const slash = s.indexOf('/');
    const host = (slash === -1 ? s : s.slice(0, slash)).replace(/^\*\./, '');
    const mask = slash === -1 ? null : s.slice(slash + 1);
    if (mask !== null && !/^\d{1,3}$/.test(mask)) return 'invalid CIDR suffix';
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
        return host.split('.').some(o => Number(o) > 255) ? 'invalid IPv4 octet' : '';
    }
    if (host.includes(':')) return ''; // assume IPv6 - let NetBird validate
    if (/^[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?)*$/.test(host)) return '';
    return 'not a valid IP, CIDR or domain';
}

async function testAutomation(cfg) {
    const c = normalizeAutomationCfg(cfg);
    const saved = !String(c.secret || '').trim() && cfg && cfg.id ? await getAutomationRow(cfg.id) : null;
    const row = { kind: c.kind, auth_secret: saved ? saved.auth_secret : '', ...settingColumns(isPorts(c) ? portsConfig(c) : c) };
    try {
        return isPorts(c) ? { kind: 'ports', ...await testPortSource(row) } : await testAddressSource(row);
    } catch (e) {
        if (!e.report) throw e;
        return isPorts(c) ? { kind: 'ports', ...e.report } : e.report;
    }
}

async function testAddressSource(row) {
    const { items, httpStatus, availableFields } = await readSource(row);
    const mappedAll = items.map(it => mapAutomationItem(row, it));
    const recordsPerAddress = new Map();
    for (const m of mappedAll) if (m.address) recordsPerAddress.set(m.key, (recordsPerAddress.get(m.key) || 0) + 1);
    const blocklist = await getBlocklist();
    let invalid = 0, blocked = 0;
    const preview = [];
    for (let i = 0; i < mappedAll.length; i++) {
        const m = mappedAll[i];
        const reason = addressIssue(m.address);
        if (reason) invalid++;
        const blockedBy = (!reason && m.address) ? addressBlockedForNetwork(m.address, row.network_id, blocklist) : null;
        if (blockedBy) blocked++;
        if (preview.length < 15) preview.push({ address: m.address, name: m.name, description: m.description, valid: !reason, blocked: !!blockedBy, blockedBy: blockedBy || undefined, reason: reason || undefined });
    }
    return {
        ok: true, stage: 'ok', httpStatus, itemsFound: items.length, total: mappedAll.length,
        valid: mappedAll.length - invalid, invalid, blocked,
        duplicateAddresses: [...recordsPerAddress.values()].filter((n) => n > 1).length,
        availableFields, preview,
    };
}

// The resources this automation manages, with orphan detection (resource gone from NetBird).
async function getAutomationManaged(id) {
    const row = await getAutomationRow(id);
    if (!row) return { resources: [] };
    const rows = await pool.query('SELECT * FROM automation_resources WHERE automation_id=$1 AND tenant=$2 ORDER BY address', [id, tnt()]);
    const lists = await liveResourcesOfRows(rows.rows);
    return {
        networkKnown: [...lists.values()].every(Boolean),
        resources: rows.rows.map(x => {
            const live = lists.get(x.network_id);
            const r = live ? live.get(x.resource_id) : null;
            return {
                address: x.address, resourceId: x.resource_id,
                status: x.status === 'adopted-disabled' ? 'disabled' : (x.status || 'active'),
                lastSeenAt: x.last_seen_at,
                orphan: live ? !r : false,
                liveEnabled: r ? r.enabled !== false : null,
                name: r ? r.name : '',
            };
        }),
    };
}

function repairAutomation(id) {
    return whenNotSyncing(id, () => dropOrphans(id));
}

async function dropOrphans(id) {
    const row = await getAutomationRow(id);
    if (!row) throw new Error('not found');
    const rows = await pool.query('SELECT external_key, resource_id, network_id FROM automation_resources WHERE automation_id=$1 AND tenant=$2', [id, tnt()]);
    const lists = await liveResourcesOfRows(rows.rows);
    if ([...lists.values()].some(l => !l)) throw new Error('could not read network resources');
    let removed = 0;
    for (const r of rows.rows) {
        if (!lists.get(r.network_id).has(r.resource_id)) {
            await pool.query('DELETE FROM automation_resources WHERE automation_id=$1 AND external_key=$2 AND tenant=$3', [id, r.external_key, tnt()]);
            removed++;
        }
    }
    return { removed };
}

// The live resources of the network each row recorded, which the automation may no longer target:
// Map(network id → Map(resource id → resource), or null when that list can't be read).
async function liveResourcesOfRows(rows) {
    const out = new Map();
    for (const nid of new Set(rows.map(r => r.network_id))) {
        const got = await netbirdReq('GET', `/api/networks/${encodeURIComponent(nid)}/resources`);
        let list = nbListBody(got);
        if (!list && got && got.status === 404) {
            const nets = nbListBody(await netbirdReq('GET', '/api/networks'));
            if (nets && !nets.some(n => n && n.id === nid)) list = []; // the network was deleted
        }
        out.set(nid, list ? new Map(list.filter(r => r && r.id).map(r => [r.id, r])) : null);
    }
    return out;
}

function forgetAutomation(id) {
    return whenNotSyncing(id, async () => {
        await pool.query('DELETE FROM automation_pending_creates WHERE automation_id=$1 AND tenant=$2', [id, tnt()]);
        const r = await pool.query('DELETE FROM automation_resources WHERE automation_id=$1 AND tenant=$2', [id, tnt()]);
        return { forgotten: r.rowCount || 0 };
    });
}

async function readManaged(row, inventory) {
    const [ours, pending] = await Promise.all([
        pool.query('SELECT * FROM automation_resources WHERE automation_id=$1 AND tenant=$2', [row.id, tnt()]),
        pool.query('SELECT * FROM automation_pending_creates WHERE tenant=$1 AND automation_id=$2', [tnt(), row.id]),
    ]);
    const live = new Map(inventory.map((r) => [r.id, r]));
    const rows = [];
    for (const r of ours.rows) {
        const own = { ...r, key: addressIdentity(r.address), network_id: r.network_id || row.network_id };
        rows.push({ ...own, deleted: !live.has(own.resource_id) && await resourceGoneConfirmed(own.network_id, own.resource_id) });
    }
    const confirmed = confirmedCreates(pending.rows, rows.filter((own) => live.has(own.resource_id)), inventory);
    const settled = new Set(confirmed.map((own) => own.external_key));
    return { rows: [...rows.filter((own) => !settled.has(own.external_key)), ...confirmed], confirmed, pending: pending.rows, live };
}

function confirmedCreates(pending, rows, inventory) {
    const ownedIds = new Set(rows.map((r) => r.resource_id));
    const ownedKeys = new Set(rows.map((r) => r.key));
    const confirmed = [];
    for (const p of pending) {
        const key = addressIdentity(p.address);
        if (ownedKeys.has(key)) continue;
        const res = inventory.find((r) => r.networkId === p.network_id && !ownedIds.has(r.id)
            && addressesEquivalent(p.address, r.address) && lower(r.name) === lower(p.name));
        if (!res) continue;
        ownedIds.add(res.id);
        confirmed.push({ key, external_key: p.external_key, address: p.address, resource_id: res.id, network_id: p.network_id, status: 'active' });
    }
    return confirmed;
}

const PORTS_SHARE = 'a Ports integration opens ports on this resource';
const ADDRESSES_SHARE = 'another integration also manages this resource';
const activeManagers = (others) => others.filter((r) => r.status !== 'disabled');

async function readOtherManagers(id) {
    const found = await pool.query(
        `SELECT r.resource_id, r.status, a.profile_ids FROM automation_resources r JOIN automations a ON a.id = r.automation_id AND a.tenant = r.tenant
         WHERE r.tenant=$1 AND r.automation_id<>$2`, [tnt(), id]);
    return found.rows;
}

async function readSharedResources(others, inventory) {
    const ports = await readPortPolicies();
    const shared = new Map(others.map((r) => [r.resource_id, ADDRESSES_SHARE]));
    if (!ports.length) return shared;
    const policies = nbListBody(await netbirdReq('GET', '/api/policies'));
    if (!policies) throw new Error("Couldn't read the policies from NetBird, so nothing was changed.");
    for (const r of followPolicies(ports, policies, inventory)) shared.set(r.resource_id, PORTS_SHARE);
    return shared;
}

function planRemovals(row, { rows, live }, sourceKeys, shared, keepers) {
    const existing = rows.filter((own) => live.has(own.resource_id));
    const gone = existing.filter((own) => !sourceKeys.has(own.key));
    const removes = row.removal_mode !== 'none', deletes = row.removal_mode === 'delete';
    const isKept = (own) => keepers.some((k) => k.resource_id === own.resource_id);
    const unkept = gone.filter((own) => removes && !isKept(own) && (deletes || !ledgerRowOff(own, live.get(own.resource_id))));
    const hasPorts = (own) => shared.get(own.resource_id) === PORTS_SHARE;
    return {
        keep: removes ? unkept.filter(hasPorts) : gone, remove: unkept.filter((own) => !hasPorts(own)), release: removes ? gone.filter(isKept) : [],
        unconfirmed: rows.filter((own) => removes && !own.deleted && !live.has(own.resource_id) && !sourceKeys.has(own.key)),
        forget: rows.filter((own) => own.deleted && !sourceKeys.has(own.key)),
    };
}

async function groupsToDetach(groups, own, live, keepers) {
    const keptGroups = await getProfileGroupIds(keepers.filter((k) => k.resource_id === own.resource_id).flatMap((k) => k.profile_ids || []));
    const attached = groupIdsOf(live.get(own.resource_id));
    return groups.filter((g) => attached.includes(g) && !keptGroups.includes(g));
}

async function planReleases(groups, release, live, keepers) {
    const steps = [];
    for (const own of release) steps.push({ own, detach: await groupsToDetach(groups, own, live, keepers) });
    return steps.filter(({ own, detach }) => detach.length || own.status !== 'disabled');
}

const detaching = (release) => release.filter((r) => r.detach.length);

function removalShare(row, { rows, live }, remove, moved, detached) {
    const isOn = (own) => live.get(own.resource_id).enabled !== false;
    const existing = rows.filter((own) => live.has(own.resource_id));
    const deletes = row.removal_mode === 'delete';
    const removing = row.removal_mode === 'none' ? 0 : (deletes ? remove.length : remove.filter(isOn).length) + moved.filter(isOn).length + detached.length;
    const removable = deletes ? existing.length : existing.filter((own) => isOn(own) || detached.includes(own)).length;
    return { removing, removable, overLimit: removing * 100 > removable * row.max_close_percent };
}

function inventoryAfterRemovals(row, inventory, remove) {
    const removed = new Set(remove.map((own) => own.resource_id));
    if (row.removal_mode === 'delete') return inventory.filter((r) => !removed.has(r.id));
    return inventory.map((r) => (removed.has(r.id) ? { ...r, enabled: false } : r));
}

const matchRank = (own) => (own.deleted ? 0 : own.status === 'disabled' ? 1 : 2);

const UNCONFIRMED = "NetBird didn't confirm whether this resource still exists";
const EMPTY_SOURCE = 'The source returned no usable addresses, so nothing was changed.';
const removalVerb = (row) => (row.removal_mode === 'delete' ? 'delete' : 'disable');

function itemPlanner({ row, groups, blocklist, inventory, dupNetworks, crossNetworks, shared, managed, lookup }) {
    const targetNetwork = String(row.network_id);
    const world = inventory.map((r) => ({ ...r }));
    const worldById = new Map(world.map((r) => [r.id, r]));
    const inUseLast = [...managed.rows].sort((a, b) => matchRank(a) - matchRank(b));
    const ownByKey = new Map(inUseLast.map((own) => [own.key, own]));
    const ownIds = new Set(managed.rows.map((own) => own.resource_id));
    const nameTaken = (name, exceptId) => world.some((r) => r.id !== exceptId && lower(r.name) === lower(name));
    const inNetwork = (networkId) => world.filter((r) => r.networkId === networkId);

    const addressTaken = async (address, networkId, exceptId) => {
        if (!crossNetworks.includes(networkId)) {
            try {
                const elsewhere = await otherNetworkConflict(address, world.filter((r) => r.networkId !== networkId && r.id !== exceptId), lookup);
                if (elsewhere) return { action: 'blocked', note: `address overlaps, or resolves to, "${elsewhere.name || elsewhere.address}" (${elsewhere.address}) in another network` };
            } catch (e) { return { action: 'overlap', note: e.message }; }
        }
        const overlapping = !dupNetworks.includes(networkId) && inNetwork(networkId).find((r) => r.id !== exceptId && r.address
            && addressesOverlap(address, String(r.address)));
        return overlapping
            ? { action: 'overlap', note: `address overlaps existing "${overlapping.name || overlapping.address}" (${overlapping.address})`, current: { ...overlapping } }
            : null;
    };

    const moveProblem = async (m, own) => {
        if (shared.has(own.resource_id)) return shared.get(own.resource_id);
        if (addressBlockedForNetwork(m.address, own.network_id, blocklist)) return 'the new address is on the blocklist';
        const taken = await addressTaken(m.address, own.network_id, own.resource_id);
        return taken ? taken.note : '';
    };

    const returnProblem = (own, res) => {
        if (own.status !== 'disabled' || dupNetworks.includes(own.network_id)) return '';
        const user = inNetwork(own.network_id).find((r) => r.id !== res.id && isOnAt(r, res.address));
        return user ? `can't turn it on again: "${user.name || user.address}" now uses ${res.address}` : '';
    };

    const nextName = (wanted, res) => {
        if (!wanted || wanted === res.name) return { name: res.name, note: '' };
        if (shared.has(res.id)) return { name: res.name, note: `keeps its name: ${shared.get(res.id)}` };
        if (nameTaken(wanted, res.id)) return { name: res.name, note: `keeps its name: "${wanted}" is taken by another resource` };
        return { name: wanted, note: '' };
    };

    const planManaged = async (m, own) => {
        const res = worldById.get(own.resource_id);
        if (!res) return { action: 'overlap', note: UNCONFIRMED };
        const current = { ...res };
        const moves = !addressesEquivalent(m.address, res.address);
        const problem = moves ? await moveProblem(m, own) : returnProblem(own, res);
        if (problem) return { action: 'overlap', current, note: moves ? `can't move to ${m.address}: ${problem}` : problem };
        const followsAddress = moves && addressesEquivalent(res.name, res.address) ? m.address : '';
        const { name, note } = nextName(m.sourceName || followsAddress, res);
        const changes = { ...(moves && { address: m.address }), ...(name !== res.name && { name }) };
        const changed = Object.keys(changes).length > 0;
        Object.assign(res, changes, own.status === 'disabled' && { enabled: true });
        const notes = [
            changes.address && `address ${current.address} → ${changes.address}`,
            changes.name && `name "${current.name}" → "${changes.name}"`, note,
        ];
        if (own.status === 'disabled') return { action: 're-enable', current, changes, changed, moves, note: ['managed resource returned to the source', ...notes].filter(Boolean).join(', ') };
        if (changed) return { action: 'update', current, changes, changed, moves, note: notes.filter(Boolean).join(', ') };
        return { action: 'unchanged', current, note };
    };

    const planNewItem = async (m) => {
        if (addressBlockedForNetwork(m.address, targetNetwork, blocklist)) return { action: 'blocked', note: 'address is on the blocklist' };
        const adoptable = findAdoptable(m.address, inNetwork(targetNetwork), ownIds);
        if (adoptable) {
            const current = { ...adoptable };
            const { name, note } = nextName(m.sourceName, adoptable);
            const renamed = name !== current.name;
            adoptable.name = name;
            ownIds.add(adoptable.id);
            return {
                action: 'adopt', current, changed: renamed, changes: renamed ? { name, ...(m.description && { description: m.description }) } : {},
                note: `takes over existing "${current.name || current.address}"${renamed ? ` and renames it to "${name}"` : ''}${note ? `, ${note}` : ''}`,
            };
        }
        const name = nameTaken(m.name, '') ? `${m.name} (${m.address})` : m.name;
        if (nameTaken(name, '')) return { action: 'conflict', note: 'name is taken by a different resource' };
        const taken = await addressTaken(m.address, targetNetwork, '');
        if (taken) return taken;
        ownIds.add(`new:${m.key}`);
        world.push({ id: `new:${m.key}`, name, address: m.address, networkId: targetNetwork });
        return { action: 'create', m: { ...m, name }, note: '' };
    };

    const withProfiles = (step) => {
        if (!step.current || step.action === 'overlap') return step;
        const attach = missingGroups(step.current, groups);
        if (!attach.length) return step;
        return { ...step, action: step.action === 'unchanged' ? 'profile' : step.action, attach, note: [step.note, 'will attach the configured Access Profile'].filter(Boolean).join(', ') };
    };

    return async (m) => {
        const own = ownByKey.get(m.key);
        if (own && !own.deleted) return { m, own, ...withProfiles(await planManaged(m, own)) };
        const step = withProfiles(await planNewItem(m));
        if (!own) return { m, ...step };
        return { m, ...step, replaced: own, note: ['the managed resource was deleted in NetBird', step.note].filter(Boolean).join(', ') };
    };
}

const changesExisting = (step) => !!step.changed || (!!step.replaced && ['create', 'adopt'].includes(step.action));

const WRITING_ACTIONS = new Set(['update', 're-enable', 'profile', 'adopt', 'create']);

function reviewId(row, removals, steps, groups, live) {
    const stateOf = (r) => [r.id, r.address, r.name, r.enabled !== false, groupIdsOf(r).sort()];
    const removed = removals.remove.map((own) => [own.key, own.network_id, stateOf(live.get(own.resource_id))]).sort();
    const written = steps.filter((s) => WRITING_ACTIONS.has(s.action)).map(({ action, m, own, current, changes, attach }) => [
        action, m.key, own ? own.network_id : row.network_id, current ? stateOf(current) : [m.address, m.name, m.description], changes, attach,
    ]);
    const released = removals.release.map(({ own, detach }) => [own.key, own.resource_id, detach]);
    return crypto.createHash('sha256').update(JSON.stringify([row.removal_mode, groups, removed, written, released])).digest('hex');
}

async function readAddressSource(row) {
    if (!row.network_id) throw new Error('no target network configured');
    return readSource(row);
}

async function planAddresses(row, { items }) {
    const networkId = row.network_id;
    const mapped = items.map((it) => mapAutomationItem(row, it));
    const usable = mapped.filter((m) => m.address);
    const [target, inventory] = await Promise.all([netbirdReq('GET', `/api/networks/${encodeURIComponent(networkId)}`), readResourceInventory()]);
    if (!target || !target.body || target.body.id !== networkId) throw new Error("Couldn't read the target network from NetBird, so nothing was changed.");
    const others = await readOtherManagers(row.id);
    const keepers = activeManagers(others);
    const managed = await readManaged(row, inventory);
    const base = { itemsFound: items.length, validCount: usable.length, managed, groups: await getProfileGroupIds(row.profile_ids), lookup: domainLookup() };
    if (!usable.length && managed.rows.length) {
        return { ...base, emptySource: true, steps: [], remove: [], release: [], keep: [], forget: [], removing: 0, removable: 0, overLimit: false, updating: 0, firstUpdate: false, planId: '' };
    }
    const shared = await readSharedResources(others, inventory);
    const sourceKeys = new Set(usable.map((m) => m.key));
    const { unconfirmed, ...removals } = planRemovals(row, managed, sourceKeys, shared, keepers);
    const planItem = itemPlanner({
        row, inventory: inventoryAfterRemovals(row, inventory, removals.remove), managed, shared, groups: base.groups, lookup: base.lookup, blocklist: await getBlocklist(),
        dupNetworks: await getDupAllowedNetworkIds(), crossNetworks: await getCrossAllowedNetworkIds(),
    });
    const steps = [], seen = new Set();
    for (const m of mapped) {
        if (!m.address) { steps.push({ m, action: 'skip', note: 'no usable address' }); continue; }
        if (seen.has(m.key)) continue;
        seen.add(m.key);
        steps.push(await planItem(m));
    }
    for (const own of unconfirmed) steps.push({ m: { key: own.key, address: own.address }, action: 'overlap', note: UNCONFIRMED });
    const release = await planReleases(base.groups, removals.release, managed.live, keepers);
    const updating = steps.filter(changesExisting).length;
    const plan = { ...removals, release };
    return {
        ...base, emptySource: false, steps, ...plan,
        ...removalShare(row, managed, removals.remove, steps.filter((s) => s.moves).map((s) => s.own), detaching(release).map((r) => r.own)),
        updating, firstUpdate: updating > 0 && !row.updates_approved, planId: reviewId(row, plan, steps, base.groups, managed.live),
    };
}

function stopReason(row, plan) {
    if (plan.emptySource) return EMPTY_SOURCE;
    const verb = [removalVerb(row), plan.steps.some((s) => s.moves) && 'move', detaching(plan.release).length && 'detach the Access Profile from'].filter(Boolean).join(' or ');
    if (plan.overLimit) return `This sync would ${verb} ${plan.removing} of ${plan.removable} resources, more than the ${row.max_close_percent}% limit, so nothing was changed. Open Dry Run to review and apply it`;
    if (plan.firstUpdate) return `This sync would update or recreate ${plan.updating} existing resource(s) for the first time, so nothing was changed. Open Dry Run to review and apply it`;
    return '';
}

async function dryRunAutomation(id) {
    const row = await getAutomationRow(id);
    if (!row) throw new Error('automation not found');
    await assertLedgerReady();
    if (isPorts(row)) return previewPortSync(row, await readPortSource(row));
    const plan = await planAddresses(row, await readAddressSource(row));
    const { itemsFound, validCount, managed, emptySource, removing, removable, overLimit, updating, firstUpdate, planId } = plan;
    const base = { ok: true, itemsFound, validCount, managed: managed.rows.length, emptySource, detaching: detaching(plan.release).length, removing, removable, overLimit, updating, firstUpdate, planId };
    if (emptySource) return { ...base, summary: {}, actions: [], warn: EMPTY_SOURCE };

    const show = (r) => r && { id: r.id, name: r.name || '', address: r.address || '', enabled: r.enabled !== false };
    const entry = (action, m, note, current) => ({ action, name: m.name || '', address: m.address || '', description: m.description || '', note, current: show(current) });
    const ledgerEntry = (action, own, note) => {
        const current = managed.live.get(own.resource_id);
        return entry(action, { name: current && current.name, address: own.address }, note, current);
    };
    const actions = [
        ...plan.remove.map((own) => ledgerEntry(removalVerb(row), own, row.removal_mode === 'delete' ? 'gone from the source - the resource will be DELETED' : 'gone from the source')),
        ...plan.keep.map((own) => ledgerEntry('keep', own, row.removal_mode === 'none' ? 'gone from the source - stays as it is' : `gone from the source - stays while ${PORTS_SHARE}`)),
        ...plan.release.map(({ own, detach }) => ledgerEntry('keep', own, `gone from the source - stays while ${ADDRESSES_SHARE}${detach.length ? ', will detach the configured Access Profile' : ''}`)),
        ...plan.forget.map((own) => ledgerEntry('skip', own, 'gone from the source and already deleted in NetBird')),
        ...plan.steps.map((s) => entry(s.action, s.m, s.note, s.current)),
    ];
    const summary = {};
    for (const a of actions) summary[a.action] = (summary[a.action] || 0) + 1;
    return { ...base, summary, actions };
}

async function runAutomation(id, opts = {}) {
    const out = await tryLock('automation', [tnt(), String(id)], () => runAutomationLocked(id, opts)).catch((e) => {
        if (e.code === SYNC_BUSY) return LOCK_BUSY;
        throw e;
    });
    return out === LOCK_BUSY ? { skipped: true, reason: 'already running' } : out;
}

const dropPendingCreate = (id, key) => pool.query('DELETE FROM automation_pending_creates WHERE tenant=$1 AND automation_id=$2 AND external_key=$3', [tnt(), id, key]);
const dropOwned = (id, key) => pool.query('DELETE FROM automation_resources WHERE automation_id=$1 AND external_key=$2 AND tenant=$3', [id, key, tnt()]);

const saveOwned = (id, own) => pool.query(
    `INSERT INTO automation_resources (automation_id, external_key, address, resource_id, network_id, status, last_seen_at, tenant)
     VALUES ($1,$2,$3,$4,$5,$6,NOW(),$7)
     ON CONFLICT (automation_id, external_key) DO UPDATE SET address=EXCLUDED.address, resource_id=EXCLUDED.resource_id, network_id=EXCLUDED.network_id, status=EXCLUDED.status, last_seen_at=NOW()`,
    [id, own.external_key, own.address, own.resource_id, own.network_id, own.status, tnt()]);

async function savePendingCreates(id, { pending, confirmed }) {
    for (const own of confirmed) await saveOwned(id, own);
    for (const p of pending) await dropPendingCreate(id, p.external_key);
}

async function attachProfiles(networkId, resource, attach, counts) {
    if (attach && await addResourceGroups(networkId, resource.id, attach)) counts.profiled++;
}

async function applyManaged(row, { action, m, own, current, changes, changed, attach }, plan, counts) {
    if (action === 're-enable') await updateResource(own.network_id, own.resource_id, { ...changes, enabled: true }, { lookup: plan.lookup });
    else if (changed) await updateResource(own.network_id, own.resource_id, changes, { lookup: plan.lookup });
    if (action === 're-enable' || changed) counts.updated++;
    const status = own.status === 'adopted-disabled' && current.enabled === false ? 'adopted-disabled' : 'active';
    await saveOwned(row.id, { ...own, address: m.address, status });
    await attachProfiles(own.network_id, current, attach, counts);
}

function ledgerId({ m, replaced }, { managed }) {
    if (replaced) return replaced.external_key;
    const usedByOldKey = managed.rows.some((own) => own.external_key === m.address);
    return usedByOldKey ? crypto.randomUUID() : m.address;
}

async function applyAdopt(row, step, plan, counts) {
    const { m, current, changes, attach } = step;
    const status = current.enabled === false ? 'adopted-disabled' : 'active';
    await saveOwned(row.id, { external_key: ledgerId(step, plan), address: m.address, resource_id: current.id, network_id: row.network_id, status });
    counts.adopted++;
    if (changes.name) await updateResource(row.network_id, current.id, changes);
    await attachProfiles(row.network_id, current, attach, counts);
}

async function applyCreate(row, step, plan, counts) {
    const { m } = step;
    const { groups, lookup } = plan;
    const rowId = ledgerId(step, plan);
    const beforeWrite = () => pool.query(
        `INSERT INTO automation_pending_creates (tenant, automation_id, external_key, network_id, address, name) VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (tenant, automation_id, external_key) DO UPDATE SET network_id=EXCLUDED.network_id, address=EXCLUDED.address, name=EXCLUDED.name`,
        [tnt(), row.id, rowId, row.network_id, m.address, m.name]);
    const out = await createClientResource(row.network_id, { name: m.name, address: m.address, description: m.description, groups, policies: [] }, { beforeWrite, wildcardAllowed: true, lookup })
        .catch(async (e) => {
            const refusedByNetbird = e.nbStatus > 0;
            if (refusedByNetbird) await dropPendingCreate(row.id, rowId);
            throw e;
        });
    const resourceId = out && out.resource && out.resource.id;
    if (!resourceId) throw new Error('no resource id returned');
    await saveOwned(row.id, { external_key: rowId, address: m.address, resource_id: resourceId, network_id: row.network_id, status: 'active' });
    await dropPendingCreate(row.id, rowId);
    counts.created++;
}

async function applyStep(row, step, plan, counts) {
    switch (step.action) {
        case 'skip': counts.skipped++; return;
        case 'blocked': counts.blocked++; return;
        case 'conflict': counts.conflicts++; return;
        case 'overlap': throw new Error(step.note);
        case 'adopt': return applyAdopt(row, step, plan, counts);
        case 'create': return applyCreate(row, step, plan, counts);
        default: return applyManaged(row, step, plan, counts);
    }
}

async function releaseOwned(row, { own, detach }, counts) {
    if (await removeResourceGroups(own.network_id, own.resource_id, detach)) counts.updated++;
    if (own.status !== 'disabled') await dropOwned(row.id, own.external_key);
}

async function removeOwned(row, own, counts) {
    const setStatus = (status) => pool.query('UPDATE automation_resources SET status=$4 WHERE automation_id=$1 AND external_key=$2 AND tenant=$3', [row.id, own.external_key, tnt(), status]);
    if (row.removal_mode === 'delete') {
        await deleteResource(own.network_id, own.resource_id).catch(async (e) => {
            if (!(await resourceGoneConfirmed(own.network_id, own.resource_id))) throw e;
        });
        await dropOwned(row.id, own.external_key);
    } else {
        if (own.status === 'adopted-disabled') await setStatus('active');
        await setResourceEnabled(own.network_id, own.resource_id, false);
        await setStatus('disabled');
    }
    counts.disabled++;
}

async function approveAutomation(id, { planId, actor }) {
    if (!planId) throw badConfig('Review the changes first.');
    const out = await runAutomation(id, { trigger: 'approval', actor, approvedPlanId: String(planId) });
    if (out.skipped === true) throw syncBusy();
    return out;
}

function portsOutcome(result) {
    const { plan, failures, stopped } = result;
    const problems = plan.issues.map((i) => `${[i.name, i.value].filter(Boolean).join(' ')}: ${i.reason}`);
    const parts = [
        stopped,
        failures.length ? `${failures.length} address(es) failed: ${failures.slice(0, 3).join(' | ')}` : '',
        problems.length ? `${problems.length} record(s) need fixing` : '',
    ].filter(Boolean);
    return { status: parts.length ? 'warning' : 'ok', note: parts.join('. '), errors: [...failures, ...problems] };
}

const restoreStatus = (row) => pool.query('UPDATE automations SET last_status=$3 WHERE id=$1 AND tenant=$2', [row.id, tnt(), row.last_status || '']);

async function runPortsLocked(row, { trigger, actor, approvedPlanId }) {
    if (!row.enabled && approvedPlanId === null) throw badConfig('Review and approve this integration before it can sync.');
    await pool.query(`UPDATE automations SET last_status='running' WHERE id=$1 AND tenant=$2`, [row.id, tnt()]);
    let result = null, outcome;
    try {
        result = await runPortSync(row, await readPortSource(row), { approvedPlanId });
        outcome = portsOutcome(result);
    } catch (e) {
        if (approvedPlanId !== null || e.code === SYNC_BUSY) {
            await restoreStatus(row);
            throw e;
        }
        outcome = { status: 'error', note: e.message, errors: [] };
    }
    const counts = {
        created: result ? result.opened.length : 0, updated: result ? result.updated.length : 0, disabled: result ? result.closed.length : 0,
        skipped: result ? result.plan.alreadyOpen : 0, conflicts: result ? result.plan.issues.length : 0, failed: result ? result.failures.length : 0,
    };
    await pool.query(
        `INSERT INTO automation_runs (automation_id, finished_at, status, trigger, created, disabled, skipped, conflicts, failed, error, errors, tenant, updated)
         VALUES ($1, NOW(), $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [row.id, outcome.status, trigger, counts.created, counts.disabled, counts.skipped, counts.conflicts, counts.failed, outcome.note, JSON.stringify(outcome.errors), tnt(), counts.updated]);
    await pool.query('UPDATE automations SET last_run_at=NOW(), last_status=$2, last_error=$3 WHERE id=$1 AND tenant=$4', [row.id, outcome.status, outcome.note, tnt()]);
    recordAudit({
        actorId: (actor && (actor.user_id || actor.oid)) || '', actorEmail: (actor && actor.email) || 'system', actorName: (actor && actor.name) || 'Automation',
        action: 'automation.run', target: row.name,
        meta: {
            trigger, opened: result && result.opened.length ? result.opened.join(', ') : undefined, closed: result && result.closed.length ? result.closed.join(', ') : undefined,
            updated: result && result.updated.length ? result.updated.join(', ') : undefined,
            failed: counts.failed, status: outcome.status, error: outcome.note || undefined,
        },
    }).catch(() => { });
    return { status: outcome.status, ...counts, error: outcome.note };
}

async function runAutomationLocked(id, { trigger = 'schedule', actor = null, recheckDue = false, approvedPlanId = null } = {}) {
    if (recheckDue) {
        const due = await pool.query(
            `SELECT 1 FROM automations WHERE id = $1 AND tenant = $2 AND enabled = TRUE AND interval_minutes > 0
               AND (last_run_at IS NULL OR last_run_at < NOW() - make_interval(mins => interval_minutes))`, [id, tnt()]);
        if (!due.rows.length) return { skipped: true, reason: 'not due' };
    }
    const row = await getAutomationRow(id);
    if (!row) return { error: 'not found' };
    await assertLedgerReady();
    if (isPorts(row)) return runPortsLocked(row, { trigger, actor, approvedPlanId });
    await pool.query(`UPDATE automations SET last_status='running' WHERE id=$1 AND tenant=$2`, [id, tnt()]);
    const counts = { created: 0, updated: 0, adopted: 0, disabled: 0, skipped: 0, conflicts: 0, blocked: 0, failed: 0, profiled: 0 };
    const itemErrors = [];
    let runErr = '';
    let warn = '';
    try {
        const source = await readAddressSource(row);
        await oneSyncAtATime(row, async () => {
            const plan = await planAddresses(row, source);
            if (approvedPlanId !== null && (plan.emptySource || approvedPlanId !== plan.planId)) throw staleReview();
            if (approvedPlanId === null) warn = stopReason(row, plan);
            if (!warn) {
                if (approvedPlanId !== null && plan.firstUpdate) await pool.query('UPDATE automations SET updates_approved=TRUE WHERE id=$1 AND tenant=$2', [id, tnt()]);
                await savePendingCreates(id, plan.managed);
                counts.adopted += plan.managed.confirmed.length;
                const attempt = async (label, change) => {
                    try { await change(); } catch (e) {
                        counts.failed++;
                        if (itemErrors.length < 10) itemErrors.push(`${label}: ${e.message}`);
                        console.error('[automation %s] %s failed:', id, label, e.message);
                    }
                };
                for (const own of plan.remove) await attempt(`removal "${own.address}"`, () => removeOwned(row, own, counts));
                for (const r of plan.release) await attempt(`removal "${r.own.address}"`, () => releaseOwned(row, r, counts));
                for (const step of plan.steps) await attempt(`"${step.m.name || step.m.address}"`, () => applyStep(row, step, plan, counts));
                for (const own of plan.forget) await attempt(`removal "${own.address}"`, () => dropOwned(id, own.external_key));
            }
        });
    } catch (e) {
        if (approvedPlanId !== null || e.code === SYNC_BUSY) {
            await restoreStatus(row);
            throw e;
        }
        runErr = e.message || String(e);
    }
    const failNote = itemErrors.length ? `${counts.failed} item(s) failed: ${itemErrors.slice(0, 3).join(' | ')}` : '';
    const status = runErr ? 'error' : (warn || itemErrors.length) ? 'warning' : 'ok';
    const note = runErr || [warn, failNote].filter(Boolean).join(' | ');
    await pool.query(
        `INSERT INTO automation_runs (automation_id, finished_at, status, trigger, created, updated, adopted, disabled, skipped, conflicts, blocked, failed, error, errors, tenant)
         VALUES ($1, NOW(), $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
        [id, status, trigger, counts.created, counts.updated, counts.adopted, counts.disabled, counts.skipped, counts.conflicts, counts.blocked, counts.failed, note, JSON.stringify(itemErrors), tnt()]
    );
    await pool.query(`UPDATE automations SET last_run_at=NOW(), last_status=$2, last_error=$3 WHERE id=$1 AND tenant=$4`, [id, status, note, tnt()]);
    recordAudit({
        actorId: (actor && (actor.user_id || actor.oid)) || '',
        actorEmail: (actor && actor.email) || 'system',
        actorName: (actor && actor.name) || 'Automation',
        action: 'automation.run', target: row.name,
        meta: { trigger, ...counts, status, error: note || undefined },
    }).catch(() => { });
    return { status, ...counts, error: note };
}

async function runDueAutomations() {
    if (!netbirdApiConfigured()) return;
    const r = await pool.query(
        `SELECT id FROM automations
         WHERE enabled = TRUE AND interval_minutes > 0 AND tenant = $1
           AND (last_run_at IS NULL OR last_run_at < NOW() - make_interval(mins => interval_minutes))
         ORDER BY id`,
        [tnt()]
    ).catch(() => ({ rows: [] }));
    for (const a of r.rows) {
        await runAutomation(a.id, { trigger: 'schedule', recheckDue: true }).catch(e => console.error('[automation tick]', e.message));
    }
}

module.exports = {
    initAutomations,
    listAutomations, getAutomationRow, createAutomation, updateAutomation, deleteAutomation, countDeletableResources,
    getAutomationRuns, runAutomation, testAutomation, runDueAutomations,
    getAutomationManaged, repairAutomation, forgetAutomation, dryRunAutomation, approveAutomation, moveLedgerToIntegrations,
};

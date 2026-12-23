// Automations engine, extracted verbatim from db.js: external HTTP source → auto-provisioned
// NetBird resources. Owns the automations CRUD, the source poller (fetch/map/validate), the
// test + dry-run diagnostics, and the sync engine (runAutomation / runDueAutomations), plus the
// two resource helpers used exclusively by automations (resourceHasGroups, setResourceNameFrom).
//
// Dependencies are one-way: lib/automations.js -> lib/{core,http,netbird,blocklist}.js, never
// db.js. The domain functions the sync engine needs (createClientResource, deleteResource,
// setResourceEnabled, addResourceGroups, getNetworkDetail, listAccessProfiles, recordAudit) stay
// in db.js and are injected once via initAutomations(deps), called from db.js at load time before
// any automation runs. Hoisted function declarations make those bindings safe to reference at
// runtime even though they're assigned after this module is required.

const crypto = require('crypto');
const { pool } = require('./core');
const { tryLock, withLock, LOCK_BUSY } = require('./locks');
const { httpJson } = require('./http');
const { netbirdApiConfigured, currentTenantAccount, netbirdReq } = require('./netbird');
const { getBlocklist, addressBlockedForNetwork, addressesOverlap, addressesEquivalent } = require('./blocklist');
const { domainLookup, otherNetworkConflict } = require('./address-dns');
const { nbListBody } = require('./pure');
const { initPortSync, previewPortSync, runPortSync, closeAllPorts, staleReview } = require('./port-sync');
const { parseRecords } = require('./port-plan');

// DB scope of the current context: '' = main account, else the active tenant. Every automations
// table carries a `tenant` column; each query filters on tnt() so a tenant's automations, their
// managed-resource ledger and run history can never surface under - or be mutated by - another.
const tnt = () => currentTenantAccount() || '';

// Domain functions that stay in db.js (they call setResourceEnabled/deleteResource/getNetworkDetail
// /createClientResource/addResourceGroups/listAccessProfiles/recordAudit, which are domain-coupled).
// db.js injects them once via initAutomations; the sync engine references them by these bindings.
let listAccessProfiles, getNetworkDetail, addResourceGroups, setResourceEnabled, renameResource, createClientResource, deleteResource, recordAudit, getDupAllowedNetworkIds, getCrossAllowedNetworkIds, readResourceInventory, assertProfilesExist, resourceGoneConfirmed, isLinkNetwork;
function initAutomations(deps) {
    ({ listAccessProfiles, getNetworkDetail, addResourceGroups, setResourceEnabled, renameResource, createClientResource, deleteResource, recordAudit, getDupAllowedNetworkIds, getCrossAllowedNetworkIds, readResourceInventory, assertProfilesExist, resourceGoneConfirmed, isLinkNetwork } = deps);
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

// Find an existing UNMANAGED resource this source item should ADOPT: exact address hit
// first, then an EQUIVALENT one - the same host written differently (1.2.3.4 vs
// 1.2.3.4/32). Without the equivalence pass, such items tried to CREATE and died on the
// uniqueness guard instead of adopting.
function findAdoptable(address, existingByAddr, ownResourceIds) {
    const exact = existingByAddr.get(address);
    if (exact && !ownResourceIds.has(exact.id)) return exact;
    for (const r of existingByAddr.values()) {
        if (r && r.address && !ownResourceIds.has(r.id) && addressesEquivalent(address, String(r.address))) return r;
    }
    return null;
}

function resourceHasGroups(res, wantGroupIds) {
    const have = new Set((res && Array.isArray(res.groups) ? res.groups : []).map(g => (g && g.id) || g).filter(Boolean));
    return (wantGroupIds || []).every(g => have.has(g));
}

// True if a ledger row's resource is off: the removal mode disabled it ('disabled'), or it was
// already disabled when adopted ('adopted-disabled') and still is (`live` = the resource from
// getNetworkDetail, missing if it's gone).
function ledgerRowOff(own, live) {
    if (own.status === 'disabled') return true;
    return own.status === 'adopted-disabled' && !(live && live.enabled !== false);
}

// Update an existing resource's name/description from the source, preserving its
// address, groups and enabled state. `current` is the resource as returned by getNetworkDetail.
// The write itself is db.js renameResource: it reads the resource again under the Browser
// Gateway target lock, so an older read never puts back or drops a managed target group.
function setResourceNameFrom(networkId, current, name, description) {
    return renameResource(networkId, current.id, name, description);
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
        keyField: String(c.keyField || '').trim(),
        portField: String(c.portField || '').trim(),
        siteField: String(c.siteField || '').trim(),
        networkId: String(c.networkId || '').trim(),
        profileIds: Array.isArray(c.profileIds) ? c.profileIds.map(Number).filter(n => Number.isInteger(n)) : [],
        intervalMinutes: iv,
        removalMode,
    };
}

// DB row → client-safe shape (never exposes auth_secret).
function automationToApi(row) {
    const mapping = mappingOf(row);
    return {
        id: row.id, kind: isPorts(row) ? 'ports' : 'addresses', name: row.name, enabled: row.enabled !== false,
        endpointUrl: row.endpoint_url || '', authType: row.auth_type || 'none', authHeader: row.auth_header || '',
        hasSecret: !!row.auth_secret,
        sourceFormat: row.source_format === 'text' ? 'text' : 'json',
        namePrefix: row.name_prefix || '',
        itemsPath: mapping.itemsPath || '', addressField: mapping.addressField || '', nameField: mapping.nameField || '',
        descriptionField: mapping.descriptionField || '', keyField: mapping.keyField || '',
        portField: mapping.portField || '', siteField: mapping.siteField || '',
        networkId: row.network_id || '', profileIds: Array.isArray(row.profile_ids) ? row.profile_ids : [],
        intervalMinutes: row.interval_minutes == null ? 60 : row.interval_minutes, removalMode: row.removal_mode || 'disable',
        siteNetworks: row.site_networks || {}, maxClosePercent: row.max_close_percent ?? 20,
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
        itemsPath: row.items_path, keyField: row.key_field, nameField: row.name_field,
        addressField: row.address_field, descriptionField: row.description_field,
    };
}

function mappingColumns(c) {
    if (!isPorts(c)) {
        return { items_path: c.itemsPath, address_field: c.addressField, name_field: c.nameField, description_field: c.descriptionField, key_field: c.keyField };
    }
    const { itemsPath, keyField, nameField, addressField, portField, siteField } = c;
    return { port_mapping: { itemsPath, keyField, nameField, addressField, portField, siteField }, site_networks: c.siteNetworks };
}

function settingColumns(c) {
    const secret = String(c.secret || '').trim();
    return {
        name: c.name, endpoint_url: c.endpointUrl, auth_type: c.authType, auth_header: c.authHeader, ...(secret && { auth_secret: secret }),
        source_format: c.sourceFormat, name_prefix: c.namePrefix, ...mappingColumns(c),
        network_id: c.networkId, profile_ids: c.profileIds, interval_minutes: c.intervalMinutes,
        removal_mode: c.removalMode, max_close_percent: c.maxClosePercent,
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
        return insertAutomation({ ...settingColumns(c), enabled: c.enabled, tenant: tnt() });
    }
    const ports = portsConfig(c);
    await assertPortsCfg(ports);
    return withLock('automation', [tnt(), 'ports-create'], async () => {
        const existing = await pool.query(`SELECT name FROM automations WHERE tenant=$1 AND kind='ports'`, [tnt()]);
        if (existing.rows.length) throw badConfig(`This account already has a Ports integration: "${existing.rows[0].name}".`);
        return insertAutomation({ ...settingColumns(ports), kind: 'ports', enabled: false, tenant: tnt() });
    });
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

async function deleteAutomation(id) {
    const ports = isPorts(await getAutomationRow(id));
    await whenNotSyncing(id, async () => {
        if (!ports) return deleteAutomationRows(id);
        await pool.query('UPDATE automations SET enabled=FALSE WHERE id=$1 AND tenant=$2', [id, tnt()]);
        try {
            await closeAllPorts();
            await deleteAutomationRows(id);
        } catch (e) {
            throw Object.assign(new Error(`The integration was turned off but not deleted. Delete it again in a few minutes. (${e.message})`), { status: e.status || 502 });
        }
    });
}

const syncBusy = () => Object.assign(new Error('A sync is running. Try again in a minute.'), { status: 409 });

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
        return { id: value, name: `${row.name_prefix || ''}${name || address}`, site: '', address, port };
    }
    const field = (name) => (name ? dig(item, name) : undefined) ?? '';
    const m = mappingOf(row);
    const address = field(m.addressField), port = field(m.portField);
    return { id: field(m.keyField) || `${address}:${port}`, name: field(m.nameField), site: field(m.siteField), address, port };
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
        return { key: address, address, name: (row.name_prefix || '') + (name || address), description: '' };
    }
    const address = String(dig(item, row.address_field) ?? '').trim();
    const name = (row.name_field ? String(dig(item, row.name_field) ?? '').trim() : '') || address;
    const description = row.description_field ? String(dig(item, row.description_field) ?? '').trim() : '';
    const key = (row.key_field ? String(dig(item, row.key_field) ?? '').trim() : '') || address;
    return { key, address, name, description };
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
    const keyCount = new Map(), addrCount = new Map();
    for (const m of mappedAll) {
        if (m.key) keyCount.set(m.key, (keyCount.get(m.key) || 0) + 1);
        if (m.address) addrCount.set(m.address, (addrCount.get(m.address) || 0) + 1);
    }
    const dupKeys = [...keyCount.values()].filter(v => v > 1).length;
    const dupAddrs = [...addrCount.values()].filter(v => v > 1).length;
    // Flag addresses that the sync would SKIP because they're on the blocklist (scoped to
    // the target network), so the preview matches what runAutomation actually does.
    const blocklist = await getBlocklist();
    let invalid = 0, blocked = 0;
    const preview = [];
    for (let i = 0; i < mappedAll.length; i++) {
        const m = mappedAll[i];
        const reason = addressIssue(m.address);
        if (reason) invalid++;
        const blockedBy = (!reason && m.address) ? addressBlockedForNetwork(m.address, row.network_id, blocklist) : null;
        if (blockedBy) blocked++;
        if (preview.length < 15) preview.push({ key: m.key, address: m.address, name: m.name, description: m.description, valid: !reason, blocked: !!blockedBy, blockedBy: blockedBy || undefined, reason: reason || undefined });
    }
    return {
        ok: true, stage: 'ok', httpStatus, itemsFound: items.length, total: mappedAll.length,
        valid: mappedAll.length - invalid, invalid, blocked,
        duplicates: { keys: dupKeys, addresses: dupAddrs },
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
                key: x.external_key, address: x.address, resourceId: x.resource_id,
                status: x.status === 'adopted-disabled' ? 'disabled' : (x.status || 'active'),
                lastSeenAt: x.last_seen_at,
                orphan: live ? !r : false,
                liveEnabled: r ? r.enabled !== false : null,
                name: r ? r.name : '',
            };
        }),
    };
}

// Reconcile the ledger: drop rows whose NetBird resource no longer exists (orphans),
// so the next sync re-creates/re-evaluates them. A list that can't be read changes nothing.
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

// Stop managing everything (clears the ownership ledger). Resources stay in NetBird as-is.
function forgetAutomation(id) {
    return whenNotSyncing(id, async () => {
        await pool.query('DELETE FROM automation_pending_creates WHERE automation_id=$1 AND tenant=$2', [id, tnt()]);
        const r = await pool.query('DELETE FROM automation_resources WHERE automation_id=$1 AND tenant=$2', [id, tnt()]);
        return { forgotten: r.rowCount || 0 };
    });
}

async function readManaged(id, networkId, existing) {
    const [ours, pending] = await Promise.all([
        pool.query('SELECT * FROM automation_resources WHERE automation_id=$1 AND tenant=$2', [id, tnt()]),
        pool.query('SELECT * FROM automation_pending_creates WHERE tenant=$1 AND automation_id=$2', [tnt(), id]),
    ]);
    const rows = ours.rows.map((r) => ({ ...r, network_id: r.network_id || networkId }));
    const confirmed = confirmedCreates(pending.rows, rows, networkId, existing);
    const live = new Map(existing.map((r) => [r.id, r]));
    for (const list of (await liveResourcesOfRows(rows.filter((r) => r.network_id !== networkId))).values()) {
        if (!list) throw new Error('could not read existing network resources');
        for (const [resourceId, resource] of list) live.set(resourceId, resource);
    }
    return { rows: [...rows, ...confirmed], confirmed, pending: pending.rows, live };
}

function confirmedCreates(pending, rows, networkId, existing) {
    const byAddress = new Map(existing.map((r) => [String(r.address), r]));
    const ownedIds = new Set(rows.map((r) => r.resource_id));
    const ownedKeys = new Set(rows.map((r) => r.external_key));
    const confirmed = [];
    for (const p of pending) {
        const res = p.network_id === String(networkId) ? byAddress.get(p.address) : null;
        if (!res || ownedIds.has(res.id) || ownedKeys.has(p.external_key) || String(res.name || '').toLowerCase() !== p.name.toLowerCase()) continue;
        ownedIds.add(res.id);
        confirmed.push({ external_key: p.external_key, address: p.address, resource_id: res.id, network_id: p.network_id, status: 'active' });
    }
    return confirmed;
}

function planRemovals(row, managed, sourceKeys) {
    const { rows, live } = managed;
    const isOn = (own) => !ledgerRowOff(own, live.get(own.resource_id)) && !!live.get(own.resource_id) && live.get(own.resource_id).enabled !== false;
    const gone = rows.filter((own) => !sourceKeys.has(own.external_key));
    const deletes = row.removal_mode === 'delete';
    const remove = deletes ? gone : row.removal_mode === 'disable' ? gone.filter((own) => !ledgerRowOff(own, live.get(own.resource_id))) : [];
    const removing = deletes ? remove.length : remove.filter(isOn).length;
    const removable = deletes ? rows.length : rows.filter(isOn).length;
    const emptySource = !sourceKeys.size && rows.length > 0;
    const set = remove.map((own) => [own.external_key, own.resource_id, own.network_id]).sort();
    return {
        gone, remove, removing, removable, emptySource,
        overLimit: !emptySource && removing * 100 > removable * row.max_close_percent,
        planId: crypto.createHash('sha256').update(JSON.stringify([row.removal_mode, set])).digest('hex'),
    };
}

const EMPTY_SOURCE = 'The source returned no usable addresses, so nothing was changed.';
const removalVerb = (row) => (row.removal_mode === 'delete' ? 'delete' : 'disable');

async function dryRunAutomation(id) {
    const row = await getAutomationRow(id);
    if (!row) throw new Error('automation not found');
    if (isPorts(row)) return previewPortSync(row, await readPortSource(row));
    const networkId = row.network_id;
    if (!networkId) throw new Error('no target network configured');
    const { items } = await readSource(row);
    const groups = await getProfileGroupIds(row.profile_ids);
    const blocklist = await getBlocklist();
    const dupAllowed = (await getDupAllowedNetworkIds().catch(() => [])).includes(String(networkId));
    const otherNetworks = (await getCrossAllowedNetworkIds()).includes(String(networkId))
        ? null
        : (await readResourceInventory()).filter(r => r.networkId !== String(networkId));
    const lookup = domainLookup();
    const detail = await getNetworkDetail(networkId).catch(() => null);
    if (!detail || detail.resourcesListed === false) throw new Error('could not read existing network resources');
    const existing = Array.isArray(detail.resources) ? detail.resources : [];
    const existingByAddr = new Map(existing.map(r => [String(r.address), r]));
    const existingByName = new Set(existing.map(r => String(r.name || '').toLowerCase()));
    const managed = await readManaged(id, networkId, existing);
    const ownByKey = new Map(managed.rows.map(x => [x.external_key, x]));
    const ownResourceIds = new Set(managed.rows.map(x => x.resource_id));

    const mapped = items.map(it => mapAutomationItem(row, it));
    const usable = mapped.filter(m => m.address);
    const removals = planRemovals(row, managed, new Set(usable.map(m => m.key)));
    const { removing, removable, overLimit, planId, emptySource } = removals;
    const base = { itemsFound: items.length, validCount: usable.length, managed: managed.rows.length, emptySource, removing, removable, overLimit, planId };
    if (emptySource) return { ok: true, ...base, summary: {}, actions: [], warn: EMPTY_SOURCE };

    const actions = [];
    const summary = {};
    const snap = (res, ownRow) => (res || ownRow) ? {
        id: (ownRow && ownRow.resource_id) || (res && res.id) || '',
        name: (res && res.name) || '',
        address: (res && res.address) || (ownRow && ownRow.address) || '',
        enabled: res ? res.enabled !== false : undefined,
    } : undefined;
    const add = (action, m, note, current) => {
        summary[action] = (summary[action] || 0) + 1;
        if (actions.length < 20000) {
            actions.push({
                action, key: m.key || '', name: m.name || '', address: m.address || '',
                description: m.description || '', note: note || '', current,
            });
        }
    };
    const removed = new Set(removals.remove);
    for (const own of removals.gone) {
        const cur = snap(managed.live.get(own.resource_id), own);
        const m = { key: own.external_key, name: (cur && cur.name) || '', address: own.address };
        if (removed.has(own)) add(removalVerb(row), m, row.removal_mode === 'delete' ? 'gone from the source - the resource will be DELETED' : 'gone from the source', cur);
        else if (row.removal_mode === 'none') add('keep', m, 'gone from the source - stays as it is', cur);
    }
    const seen = new Set();
    for (const m of mapped) {
        if (!m.address) { add('skip', m, 'no usable address'); continue; }
        if (seen.has(m.key)) continue;
        seen.add(m.key);
        const own = ownByKey.get(m.key);
        if (own) {
            const cur = snap(managed.live.get(own.resource_id), own);
            if (own.status === 'disabled') { add('re-enable', m, 'managed resource returned to the source', cur); continue; }
            if (groups.length && !resourceHasGroups(managed.live.get(own.resource_id), groups)) {
                add('profile', m, 'will attach the configured Access Profile', cur);
                continue;
            }
            add('unchanged', m, '', cur);
            continue;
        }
        if (addressBlockedForNetwork(m.address, networkId, blocklist)) { add('blocked', m, 'address is on the blocklist'); continue; }
        const existingRes = findAdoptable(m.address, existingByAddr, ownResourceIds);
        if (existingRes) {
            const rename = m.name && m.name.toLowerCase() !== String(existingRes.name || '').toLowerCase() && !existingByName.has(m.name.toLowerCase());
            add('adopt', m, `takes over existing "${existingRes.name || existingRes.address}"${rename ? ` and renames it to "${m.name}"` : ''}`, snap(existingRes));
            ownResourceIds.add(existingRes.id);
        } else if (existingByName.has(m.name.toLowerCase())) {
            add('conflict', m, 'name is taken by a different resource (different address)');
        } else {
            let elsewhere;
            try { elsewhere = otherNetworks && await otherNetworkConflict(m.address, otherNetworks, lookup); }
            catch (e) { add('overlap', m, `${e.message} - a real run fails on this item`); continue; }
            if (elsewhere) {
                add('blocked', m, `address overlaps, or resolves to, "${elsewhere.name || elsewhere.address}" (${elsewhere.address}) in another network`);
                continue;
            }
            const overlapping = !dupAllowed && [...existingByAddr.values()].find(r => r && r.address && addressesOverlap(m.address, String(r.address)));
            if (overlapping) {
                add('overlap', m, `address overlaps existing "${overlapping.name || overlapping.address}" (${overlapping.address}) - a real run fails on this item`, snap(overlapping));
                continue;
            }
            add('create', m, '');
            existingByAddr.set(m.address, { id: `dry:${m.key}`, name: m.name, address: m.address, enabled: true });
            existingByName.add(m.name.toLowerCase());
        }
    }

    const totalPlanned = Object.values(summary).reduce((a, b) => a + b, 0);
    return { ok: true, ...base, summary, actions, truncated: totalPlanned > actions.length };
}

async function runAutomation(id, opts = {}) {
    const out = await tryLock('automation', [tnt(), String(id)], () => runAutomationLocked(id, opts));
    return out === LOCK_BUSY ? { skipped: true, reason: 'already running' } : out;
}

const dropPendingCreate = (id, key) => pool.query('DELETE FROM automation_pending_creates WHERE tenant=$1 AND automation_id=$2 AND external_key=$3', [tnt(), id, key]);

async function savePendingCreates(id, { pending, confirmed }) {
    for (const own of confirmed) {
        await pool.query(
            `INSERT INTO automation_resources (automation_id, external_key, address, resource_id, network_id, status, last_seen_at, tenant)
             VALUES ($1,$2,$3,$4,$5,'active',NOW(),$6) ON CONFLICT (automation_id, external_key) DO NOTHING`,
            [id, own.external_key, own.address, own.resource_id, own.network_id, tnt()]);
    }
    for (const p of pending) await dropPendingCreate(id, p.external_key);
}

async function approveAutomation(id, { planId, actor }) {
    if (!planId) throw badConfig('Review the changes first.');
    const out = await runAutomation(id, { trigger: 'approval', actor, approvedPlanId: String(planId) });
    if (out.skipped === true) throw syncBusy();
    return out;
}

function portsOutcome(result) {
    const { plan, failures, stopped } = result;
    const problems = plan.issues.map((i) => `${[i.id, i.name, i.value].filter(Boolean).join(' ')}: ${i.reason}`);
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
        if (approvedPlanId !== null) {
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
    if (isPorts(row)) return runPortsLocked(row, { trigger, actor, approvedPlanId });
    await pool.query(`UPDATE automations SET last_status='running' WHERE id=$1 AND tenant=$2`, [id, tnt()]);
    const counts = { created: 0, updated: 0, adopted: 0, disabled: 0, skipped: 0, conflicts: 0, blocked: 0, failed: 0, profiled: 0 };
    const itemErrors = [];
    let runErr = '';
    let warn = '';
    try {
        const networkId = row.network_id;
        if (!networkId) throw new Error('no target network configured');
        const { items } = await readSource(row);
        const groups = await getProfileGroupIds(row.profile_ids);
        const blocklist = await getBlocklist();

        const detail = await getNetworkDetail(networkId).catch(() => null);
        if (!detail || detail.resourcesListed === false) throw new Error('could not read existing network resources - aborting to avoid duplicates');
        const existing = Array.isArray(detail.resources) ? detail.resources : [];
        const existingByAddr = new Map(existing.map(r => [String(r.address), r]));
        const existingByName = new Set(existing.map(r => String(r.name || '').toLowerCase()));
        let otherNetworks;
        const otherNetworkResources = async () => {
            if (otherNetworks === undefined) {
                otherNetworks = (await getCrossAllowedNetworkIds()).includes(String(networkId))
                    ? null
                    : (await readResourceInventory()).filter(r => r.networkId !== String(networkId));
            }
            return otherNetworks;
        };
        const lookup = domainLookup();

        const ensureProfile = async (resourceId, snapshot, label, inNetwork = networkId) => {
            if (!groups.length || resourceHasGroups(snapshot, groups)) return;
            try { if (await addResourceGroups(inNetwork, resourceId, groups)) counts.profiled++; }
            catch (e) { console.error('[automation %s] access-profile assign %s "%s" failed:', id, label, resourceId, e.message); }
        };

        const managed = await readManaged(id, networkId, existing);
        const ownByKey = new Map(managed.rows.map(x => [x.external_key, x]));
        const ownResourceIds = new Set(managed.rows.map(x => x.resource_id));
        const seen = new Set();

        const mapped = items.map(it => mapAutomationItem(row, it));
        const removals = planRemovals(row, managed, new Set(mapped.filter(m => m.address).map(m => m.key)));
        if (approvedPlanId !== null && (removals.emptySource || approvedPlanId !== removals.planId)) throw staleReview();
        if (removals.emptySource) {
            warn = EMPTY_SOURCE;
        } else if (approvedPlanId === null && removals.overLimit) {
            warn = `This sync would ${removalVerb(row)} ${removals.removing} of ${removals.removable} resources, more than the ${row.max_close_percent}% limit, so nothing was changed. Open Dry Run to review and apply it`;
        } else {
        await savePendingCreates(id, managed);
        counts.adopted += managed.confirmed.length;
        for (const m of mapped) {
            if (!m.address) { counts.skipped++; continue; }
            if (seen.has(m.key)) continue;
            seen.add(m.key);
            try {
                const own = ownByKey.get(m.key);
                if (own) {
                    // Already managed by us → keep it in sync (re-enable if the removal mode disabled it).
                    if (own.status === 'disabled') {
                        await setResourceEnabled(own.network_id, own.resource_id, true);
                        await pool.query(`UPDATE automation_resources SET status='active', address=$3, last_seen_at=NOW() WHERE automation_id=$1 AND external_key=$2 AND tenant=$4`, [id, m.key, m.address, tnt()]);
                        counts.updated++;
                    } else if (own.status === 'adopted-disabled') {
                        // Already disabled when adopted: never enable it here. Once it's enabled
                        // in NetBird, manage it like any active row.
                        const enabled = !ledgerRowOff(own, managed.live.get(own.resource_id));
                        await pool.query(`UPDATE automation_resources SET ${enabled ? "status='active', " : ''}address=$3, last_seen_at=NOW() WHERE automation_id=$1 AND external_key=$2 AND tenant=$4 AND status='adopted-disabled'`, [id, m.key, m.address, tnt()]);
                    } else {
                        await pool.query(`UPDATE automation_resources SET address=$3, last_seen_at=NOW() WHERE automation_id=$1 AND external_key=$2 AND tenant=$4`, [id, m.key, m.address, tnt()]);
                    }
                    // Reconcile the Access Profile (e.g. one added to the automation after this
                    // resource was first created/adopted).
                    await ensureProfile(own.resource_id, managed.live.get(own.resource_id), 'managed', own.network_id);
                    continue;
                }
                // Blocklist applies to NEW creates/adopts only (already-managed ones above are untouched).
                if (addressBlockedForNetwork(m.address, networkId, blocklist)) { counts.blocked++; continue; }
                const existingRes = findAdoptable(m.address, existingByAddr, ownResourceIds);
                if (existingRes) {
                    // A resource with this address exists but we don't manage it yet (e.g. a
                    // manually-added IP). Adopt it - from now on its lifecycle is managed, so
                    // it'll be disabled when it disappears from the source. One that's already
                    // disabled stays disabled until it's enabled in NetBird.
                    const adoptStatus = existingRes.enabled === false ? 'adopted-disabled' : 'active';
                    await pool.query(
                        `INSERT INTO automation_resources (automation_id, external_key, address, resource_id, network_id, status, last_seen_at, tenant)
                         VALUES ($1,$2,$3,$4,$5,$6,NOW(),$7)
                         ON CONFLICT (automation_id, external_key) DO UPDATE SET address=EXCLUDED.address, resource_id=EXCLUDED.resource_id, status=EXCLUDED.status, last_seen_at=NOW()`,
                        [id, m.key, m.address, existingRes.id, networkId, adoptStatus, tnt()]
                    );
                    ownResourceIds.add(existingRes.id);
                    counts.adopted++;
                    // Bring the resource's name in line with the source (skip if the name is
                    // already taken by a different resource, to avoid a duplicate-name error).
                    const curName = String(existingRes.name || '');
                    if (m.name && m.name.toLowerCase() !== curName.toLowerCase() && !existingByName.has(m.name.toLowerCase())) {
                        try {
                            await setResourceNameFrom(networkId, existingRes, m.name, m.description);
                            existingByName.delete(curName.toLowerCase());
                            existingByName.add(m.name.toLowerCase());
                            existingRes.name = m.name;
                        } catch (e) {
                            console.error('[automation %s] adopt-rename "%s" failed:', id, m.key, e.message);
                        }
                    }
                    await ensureProfile(existingRes.id, existingRes, 'adopt');
                } else if (existingByName.has(m.name.toLowerCase())) {
                    // The name is taken by a different resource (different address) - NetBird
                    // won't allow a duplicate name, and we can't safely adopt. Real conflict.
                    counts.conflicts++;
                } else if (await otherNetworkResources().then(others => others && otherNetworkConflict(m.address, others, lookup))) {
                    counts.blocked++;
                } else {
                    const recordPending = () => pool.query(
                        `INSERT INTO automation_pending_creates (tenant, automation_id, external_key, network_id, address, name) VALUES ($1,$2,$3,$4,$5,$6)
                         ON CONFLICT (tenant, automation_id, external_key) DO UPDATE SET network_id=EXCLUDED.network_id, address=EXCLUDED.address, name=EXCLUDED.name`,
                        [tnt(), id, m.key, networkId, m.address, m.name]);
                    const out = await createClientResource(networkId, { name: m.name, address: m.address, description: m.description, groups, policies: [] }, { beforeWrite: recordPending, wildcardAllowed: true, lookup });
                    const rid = out && out.resource && out.resource.id;
                    if (!rid) throw new Error('no resource id returned');
                    await pool.query(
                        `INSERT INTO automation_resources (automation_id, external_key, address, resource_id, network_id, status, last_seen_at, tenant)
                         VALUES ($1,$2,$3,$4,$5,'active',NOW(),$6)
                         ON CONFLICT (automation_id, external_key) DO UPDATE SET address=EXCLUDED.address, resource_id=EXCLUDED.resource_id, status='active', last_seen_at=NOW()`,
                        [id, m.key, m.address, rid, networkId, tnt()]
                    );
                    await dropPendingCreate(id, m.key);
                    // Track within this run so two source items can't collide with each other.
                    existingByAddr.set(m.address, { id: rid, name: m.name, address: m.address, enabled: true });
                    existingByName.add(m.name.toLowerCase());
                    ownResourceIds.add(rid);
                    counts.created++;
                }
            } catch (e) {
                counts.failed++;
                if (itemErrors.length < 10) itemErrors.push(`"${m.name || m.address || m.key}": ${e.message}`);
                console.error('[automation %s] item "%s" failed:', id, m.key, e.message);
            }
        }

            for (const own of removals.remove) {
                try {
                    if (row.removal_mode === 'delete') {
                        // In the network the row recorded. Keep tracking the resource (retried on the next run)
                        // unless it was deleted or NetBird confirms it is gone.
                        await deleteResource(own.network_id, own.resource_id).catch(async (e) => {
                            if (!(await resourceGoneConfirmed(own.network_id, own.resource_id))) throw e;
                        });
                        await pool.query('DELETE FROM automation_resources WHERE automation_id=$1 AND external_key=$2 AND tenant=$3', [id, own.external_key, tnt()]);
                        counts.disabled++;
                    } else {
                        // Mark it active first, so a failure before the 'disabled' write below
                        // leaves a row the next sync disables again rather than one it skips.
                        if (own.status === 'adopted-disabled') {
                            await pool.query(`UPDATE automation_resources SET status='active' WHERE automation_id=$1 AND external_key=$2 AND tenant=$3 AND status='adopted-disabled'`, [id, own.external_key, tnt()]);
                        }
                        await setResourceEnabled(own.network_id, own.resource_id, false);
                        await pool.query(`UPDATE automation_resources SET status='disabled' WHERE automation_id=$1 AND external_key=$2 AND tenant=$3`, [id, own.external_key, tnt()]);
                        counts.disabled++;
                    }
                } catch (e) {
                    counts.failed++;
                    if (itemErrors.length < 10) itemErrors.push(`removal "${own.address || own.external_key}": ${e.message}`);
                    console.error('[automation %s] removal of "%s" failed:', id, own.external_key, e.message);
                }
            }
        }
    } catch (e) {
        if (approvedPlanId !== null) {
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
    listAutomations, getAutomationRow, createAutomation, updateAutomation, deleteAutomation,
    getAutomationRuns, runAutomation, testAutomation, runDueAutomations,
    getAutomationManaged, repairAutomation, forgetAutomation, dryRunAutomation, approveAutomation,
};

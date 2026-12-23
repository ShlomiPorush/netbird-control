'use strict';

const { pool } = require('./core');
const { apiError, writeAuditStrict, keyActor, QUERY_TIMEOUT_MS } = require('./api-keys');
const { netbirdApiConfigured, netbirdReq, readMspStatus, runWithTenant, tenantAccessError } = require('./netbird');

const OWN_ACCOUNT = Object.freeze({ ownAccountOnly: true });
const ISO_WITH_ZONE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

const isText = (v) => typeof v === 'string' && v.trim() !== '';
const textOrNull = (v) => (isText(v) ? v : null);
const isCount = (v) => Number.isSafeInteger(v) && v >= 0;
const isOk = (r) => !!r && r.status >= 200 && r.status < 300;

function listFailed(reason) {
    console.error('[api v1] tenant list:', reason);
    return apiError(502, 'TENANT_LIST_FAILED', "The tenant list couldn't be read from NetBird. Try again.");
}

function isoDate(v) {
    if (typeof v !== 'string' || !ISO_WITH_ZONE.test(v)) return null;
    const t = Date.parse(v);
    return t > 0 ? new Date(t).toISOString() : null;
}

function usageOf(answer) {
    const u = isOk(answer) ? answer.body : null;
    if (!u || ![u.active_users, u.total_users, u.active_peers, u.total_peers].every(isCount)) return null;
    return { activeUsers: u.active_users, totalUsers: u.total_users, activePeers: u.active_peers, totalPeers: u.total_peers };
}

function planOf(answer) {
    const tier = isOk(answer) && answer.body ? answer.body.plan_tier : undefined;
    return typeof tier === 'string' ? { tier: tier || 'free' } : null;
}

async function readTenantRows() {
    const answer = await netbirdReq('GET', '/api/integrations/msp/tenants');
    if (!answer || answer.status !== 200 || !Array.isArray(answer.body)) throw listFailed(`no list (HTTP ${(answer && answer.status) || 0})`);
    const rows = answer.body;
    if (!rows.every((t) => t && isText(t.id))) throw listFailed('a row has no id');
    if (new Set(rows.map((t) => t.id)).size !== rows.length) throw listFailed('an id is repeated');
    return rows;
}

async function readUsageAndPlan(tenant) {
    const unread = { plan: null, usage: null };
    if (String(tenant.status).toLowerCase() === 'invited') return unread;
    try {
        const refusal = await tenantAccessError(tenant.id, OWN_ACCOUNT);
        if (refusal) {
            console.warn('[api v1] tenant %s: usage and plan not read: %s', tenant.id, refusal);
            return unread;
        }
        const [usage, subscription] = await runWithTenant(tenant.id, () => Promise.all([
            netbirdReq('GET', '/api/integrations/billing/usage'),
            netbirdReq('GET', '/api/integrations/billing/subscription'),
        ]), OWN_ACCOUNT);
        return { plan: planOf(subscription), usage: usageOf(usage) };
    } catch (e) {
        console.error('[api v1] tenant %s: usage and plan not read: %s', tenant.id, e.message);
        return unread;
    }
}

async function readTenants() {
    if (!netbirdApiConfigured()) throw listFailed('the NetBird API is not connected');
    const msp = await readMspStatus().catch((e) => { throw listFailed(e.message); });
    if (!msp.available) throw apiError(403, 'NOT_MSP_ACCOUNT', 'The connected NetBird account is not an activated MSP account, so it has no tenants.');
    const rows = await readTenantRows();
    return Promise.all(rows.map(async (t) => ({
        id: t.id,
        name: textOrNull(t.name),
        domain: textOrNull(t.domain),
        status: textOrNull(t.status),
        createdAt: isoDate(t.created_at),
        ...(await readUsageAndPlan(t)),
    })));
}

async function listTenants(key) {
    const tenants = await readTenants();
    const meta = {
        keyId: key.id, tenants: tenants.length,
        withoutUsage: tenants.filter((t) => !t.usage).length, withoutPlan: tenants.filter((t) => !t.plan).length,
    };
    try {
        await writeAuditStrict(pool, { ...keyActor(key), action: 'tenant.usage_read', meta, timeoutMs: QUERY_TIMEOUT_MS });
    } catch (e) {
        console.error('[api v1] tenant read audit failed:', e.message);
        throw apiError(503, 'AUDIT_FAILED', "The request couldn't be recorded, so no tenants were returned. Try again.");
    }
    return { tenants };
}

module.exports = { listTenants };

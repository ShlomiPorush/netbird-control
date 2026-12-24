// quiet: dotenv 17+ otherwise logs an "injecting env" line on every start.
require('dotenv').config({ quiet: true });
const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
const { auth, requiresAuth } = require('express-openid-connect');
const { parseTrustProxy, limiterOptions } = require('./lib/rate-limit');
const { safeReturnTo, isPlausibleEmail, viewerOwnsPeer } = require('./lib/pure');
const { missingSsoSettings } = require('./lib/sso-config');
const { dbPasswordProblem } = require('./lib/db-config');
const { withCancelOnClose, DB_CONNECTION } = require('./lib/core');
const { Client: PgClient } = require('pg');
const { createLeader } = require('./lib/leader');
const { settleTelegramQueue } = require('./lib/telegram');
const { createCloudStatus, usesNetbirdCloud } = require('./lib/cloud-status');
const { initializeDatabase, moveLedgerToIntegrations, ensureLogIndexes, reclassifyEventTypes, addEvent, addAdminEvent, queryEvents, queryTrafficSummary, queryAdminEvents, getAdminStats, syncIpAssignments, queryIpHistory, getIpHistoryUsers, getHourlyEventCounts, getReverseProxyStatus, bustReverseProxyCache, getProxyAccessLogs, syncProxyAccessLogs, getProxyLogUsers, getProxyLogsSummary, getProxyServiceStats, getProxyDomains, createProxyService, exposeDockerService, getProxyServiceRaw, sanitizeProxyService, updateProxyService, deleteProxyService, getProxyTargetOptions, checkAddressOverlaps, getDistinctUsers, getDistinctSources, getStats, getAllUsers, getAllPeers, getPeerDetail, deletePeer, revokePeerBypass, getGroups, getGroupDetail, createGroup, renameGroup, deleteGroup, getUserDetail, deleteUser, getNetworks, getNetworkDetail, getUsageData, getAllPolicies, createPolicy, updatePolicy, checkResourcePolicySync, deletePolicy, policyRenamePlan, applyPolicyRenames, createNetwork, updateNetwork, deleteNetwork, setNetworkAllowDuplicates, setNetworkAllowCrossNetwork, createNetworkRouter, deleteNetworkRouter, setUpLaunchNetwork, releaseLaunchNetwork, checkLaunchNetwork, getAllGrants, setNetworkGrants, getAdGroups, createClientResource, editResource, deleteResource, mergeResources, moveResources, scanResourceConflicts, setResourceEnabled, setResourcePolicy, syncResourcePolicies, getNetbirdGroups, resolveGrantGroups, getTemplates, getTemplate, createTemplate, updateTemplate, deleteTemplate, getFilterConfig, getFilterRules, createFilterRule, updateFilterRule, deleteFilterRule, scanEvents, deleteEventsByIds, getSetting, setSetting, getNbApiConfig, setNbApiConfig, getWebhookConfig, getNetbirdWebhookStatus, getIngestionHealth, noteWebhookDelivery, setWebhookSilenceHours, setWebhookConfig, getWebhookToken, getTelegramConfig, setTelegramConfig, getTelegramQueueStats, getAdminEventTypes, getBillingSummary, telegramTest, telegramCreateTopics, getTelegramWebhookSecret, telegramSetWebhook, telegramDeleteWebhook, handleTelegramCallback, getSmtpConfig, setSmtpConfig, smtpTest, getFeaturePermsConfig, setFeaturePermsConfig, resolveFeaturePerms, getAutoApprovalConfig, setAutoApprovalConfig, getApproverConfig, setApproverConfig, getApproverGroupIds, searchRequestTargets, createAccessRequest, listAccessRequests, countPendingRequests, approveAccessRequest, denyAccessRequest, cancelAccessRequest, backfillApprovedDurations, recordAudit, getAuditLog, listAccessProfiles, createAccessProfile, updateAccessProfile, deleteAccessProfile, getAccessProfileUsage, getNetworkDefaultProfiles, getAllNetworkDefaultProfiles, setNetworkDefaultProfiles, listPostureChecks, createPostureCheck, updatePostureCheck, deletePostureCheck, getCountries, getCities, listAutomations, getAutomationRow, createAutomation, updateAutomation, deleteAutomation, countDeletableResources, getAutomationRuns, runAutomation, testAutomation, runDueAutomations, getAutomationManaged, repairAutomation, forgetAutomation, getBlocklist, addBlocklistEntry, addBlocklistEntries, updateBlocklistEntry, deleteBlocklistEntry, addressBlockedForNetwork, scanBlockedResources, enforceBlockedResources, listTemporaryAccessGrants, createTemporaryAccessGrant, revokeTemporaryAccessGrant, extendTemporaryAccessGrant, deleteTemporaryAccessGrant, revokeExpiredGrants, reconcileActiveGrants, resetAllStuckRuns, reloadConfigCaches, ensureSettingsCurrent, cleanupStuckCreatingGrants, revokeExpiredBypasses, escalatePendingRequests, sendAccessReviewDigest, checkTrafficAnomalies, purgeOldEvents, getRetentionStatus, getSystemStats, exportAppSettings, importAppSettings, getInternalBackupStatus, setBackupPassphrase, getInternalBackupConfig, setInternalBackupConfig, runInternalBackup, restoreInternalBackup, readBackupFile, backupFilePath, internalBackupTick, BACKUP_DIR, runRecertification, openRecertRound, getRecertification, decideRecertItem, cancelRecertRound, listRecertRounds, getRecertRound, isActiveDelegate, setPeerMeta, getAllPeerTags, bulkTagPeers, dryRunAutomation, approveAutomation, listRecurringAccess, createRecurringAccess, updateRecurringAccess, deleteRecurringAccess, runRecurringAccess, getSecurityConfig, setSecurityConfig, resolveUsersForEvents, resolveAdminEventInitiators, getOwnNetbirdUserId, ensurePeersFresh, ensureUsersFresh, resetNbCaches, resolveViewer, getUserPeerGroupIds, netbirdApiConfigured, fetchUserGroups, graphGroupDiag, NETBIRD_READONLY } = require('./db');

const { getOutboundLog, getOutboundBody, scanCleanup, setCleanupIgnore, notifySchedJobAlert, diagHosts, diagWhoAmI, diagnoseDevice, diagnoseTarget, diagnoseAddress, ingestNbNotification, getNbNotices, dismissNbNotification, getNotifWebhookToken, runWithTenant, currentTenantAccount, getMspStatus, listMspTenants, listMspSwitcher, createMspTenant, updateMspTenant, deleteMspTenant, verifyMspTenantDomain, getMspTenantOverview, getMspBillingPlans, setMspTenantSubscription, tenantAccessError, setMspTenantToken, setMspProvisioningToken, provisionTenantServiceUser, rotateTenantTokens, getMspProvisioningToken, netbirdGet, getGroupRefMap, forEachTenant, listActiveTenantIds, getRetentionDays, setRetentionDays, getBuiltinNoise, setBuiltinNoise, propagateFilterRules, propagateBlocklist, seedTenantDefaults, computeTenantDrift, autoConfigureNbNotifications, autoConfigureNbEventStreaming, tenantNameOf, getTenantDefaults, setTenantDefaults, deriveDefaultsFromMain, mfaSupported, getNetbirdSettings, saveNetbirdSettings, getFleetReport, getMspDigestConfig, setMspDigestConfig, sendMspDigest, getEmailNotifications, emailNotificationsPatch, saveEmailNotifications, inviteUser, resendUserInvite, setUserBlocked, resetUserMfa, setGroupPeers, addUsersToGroup, removeUsersFromGroup, USER_ROLES, createSetupKey, refuseManagedGroupEdit, removeUserManagedGroups, getInviteDefaultGroups, setInviteDefaultGroups, isNoiseTraffic, eventMatchesFilters, syncTrafficEvents, setTrafficPullConfig, getTrafficPullStatus, syncAuditEvents, setAuditPullConfig, getAuditPullStatus, getEdrAutoBypassConfig, setEdrAutoBypassConfig, revokeBypassByHuman, setLeaderCheck, retryUserIntents, deliverOutbox, reconcileApprovingRequests, trackBackground, backgroundWork, EDR_OS_LABELS, getResourceInNetwork } = require('./db');

// AD group whose members are treated as admins (in addition to NetBird owner/admin)
const ADMIN_GROUP_ID = process.env.ADMIN_GROUP_ID || '';
// Bulk-deleting stored events is destructive and intentionally NOT for every admin - only the
// explicit allow-list of emails (comma-separated). Empty + SSO on = nobody can purge.
const EVENT_PURGE_ADMINS = (process.env.EVENT_PURGE_ADMINS || '')
    .split(',').map(s => s.trim().toLowerCase()).filter(Boolean);

// Resolve the protocol/ports for a chosen template id (or 'manual')
async function resolveTemplatePorts(template, protocol, ports) {
    if (template === 'manual') {
        const p = ['tcp', 'udp', 'all', 'icmp'].includes(protocol) ? protocol : 'tcp';
        const pts = Array.isArray(ports) ? ports.map(x => String(x).trim()).filter(Boolean) : [];
        return { protocol: p, ports: (p === 'all' || p === 'icmp') ? [] : pts };
    }
    const t = await getTemplate(parseInt(template, 10));
    if (!t) throw new Error('Unknown template');
    const p = t.protocol || 'all';
    return { protocol: p, ports: (p === 'all' || p === 'icmp') ? [] : t.ports };
}

function defaultPolicySourceGroups(networkId, grants) {
    const rows = grants[networkId] || [];
    return resolveGrantGroups(rows.filter(g => g.access === 'edit' && g.policySource !== false).map(g => g.id));
}

async function policySourceScope(viewer, networkId, grants) {
    if (viewer.isAdmin) return { anyGroup: true };
    const rows = grants[networkId] || [];
    const defaults = await defaultPolicySourceGroups(networkId, grants);
    const grantable = await resolveGrantGroups(rows.filter(g => g.access === 'source').map(g => g.id));
    const seen = new Set();
    const allowed = [...defaults, ...grantable].filter(g => !seen.has(g.id) && seen.add(g.id));
    return { anyGroup: false, defaults, allowed, canChoose: grantable.length > 0 };
}

async function resolvePolicySources(viewer, networkId, grants, policies) {
    const list = Array.isArray(policies) ? policies : [];
    const extras = (p) => ({
        name: p.name, description: p.description, enabled: p.enabled, bidirectional: p.bidirectional,
        postureChecks: Array.isArray(p.postureChecks) ? p.postureChecks.filter(Boolean) : [],
        ...(p.id ? { id: p.id } : {}),
    });
    const scope = await policySourceScope(viewer, networkId, grants);
    if (scope.anyGroup) {
        return list.map(p => ({
            sources: (p.sources || []).filter(Boolean),
            protocol: p.protocol,
            ports: p.ports,
            ...extras(p),
        }));
    }
    const allowed = new Set(scope.allowed.map(g => g.id));
    const srcIds = scope.defaults.map(g => g.id);
    return list.map(p => {
        const chosen = (p.sources || []).map(String).filter(s => allowed.has(s));
        return { sources: chosen.length ? chosen : srcIds, protocol: p.protocol, ports: p.ports, ...extras(p) };
    });
}

// Record an audit-log entry for a change made through the app (fire-and-forget).
function audit(viewer, action, target, meta) {
    // Actions performed while managing an MSP tenant are tagged with the tenant id, so the
    // audit log always shows WHICH account a change touched.
    const tenant = currentTenantAccount();
    return recordAudit({
        actorId: (viewer && (viewer.user_id || viewer.oid)) || '',
        actorEmail: (viewer && viewer.email) || '',
        actorName: (viewer && viewer.name) || '',
        action,
        target: target || '',
        meta: tenant ? { ...(meta || {}), tenant } : (meta || null),
    });
}

// Audit metas show the network's NAME, not its opaque NetBird id - both the Audit Logs
// page and the Telegram notifications read this meta verbatim.
async function netLabel(id) {
    try { return (((await getNetworks()).find(n => n && n.id === id)) || {}).name || id; }
    catch { return id; }
}

// Resolve an entity's display name BEFORE deleting it, so the audit target survives the
// object (a deleted object can't be resolved later). Falls back to the raw id.
async function labelBeforeDelete(kind, id) {
    try {
        if (kind === 'network') return await netLabel(id);
        if (kind === 'peer') return ((await getAllPeers()).find(p => p && p.id === id) || {}).name || id;
        if (kind === 'group') return ((await getGroups()).find(g => g && g.id === id) || {}).name || id;
        if (kind === 'policy') return ((await netbirdGet(`/api/policies/${encodeURIComponent(id)}`)) || {}).name || id;
        if (kind === 'posture') return ((await netbirdGet(`/api/posture-checks/${encodeURIComponent(id)}`)) || {}).name || id;
    } catch { /* fall through to the raw id */ }
    return id;
}

// nosemgrep: javascript.express.security.audit.express-check-csurf-middleware-usage.express-check-csurf-middleware-usage -- CSRF is mitigated without csurf: login uses express-openid-connect with a SameSite=Lax, httpOnly session cookie (configured below), so cross-site requests don't carry it; the webhook authenticates with a Bearer token (no cookie); and the API is JSON-only and same-origin.
const app = express();
const PORT = process.env.PORT || 3000;
const WEBHOOK_AUTH_TOKEN = process.env.WEBHOOK_AUTH_TOKEN || '';

// ─── SSO / OIDC (Azure AD) - optional, auto-enabled when configured ───
const AUTH_ENABLED = !!(
    process.env.OIDC_ISSUER_BASE_URL &&
    process.env.OIDC_CLIENT_ID &&
    process.env.OIDC_CLIENT_SECRET &&
    process.env.BASE_URL
);

// Which proxies may report the client address (X-Forwarded-*): TRUST_PROXY, in Express
// 'trust proxy' syntax. Default: none, so req.ip is the TCP peer and a client can't spoof it
// with a header (the per-IP rate limits and the failed-token throttle key on it). Behind a
// reverse proxy, set it to that proxy's address or CIDR - see lib/rate-limit.js.
app.set('trust proxy', parseTrustProxy(process.env.TRUST_PROXY));
// 1mb is plenty for every route EXCEPT the settings restore, which also carries the app-config
// TABLES (automations / blocklist could push past 1mb) and gets its own 10mb parser on the route.
const jsonBody1mb = express.json({ limit: '1mb' });
const browserFiles = require('./lib/remote-browser-files');
const dns = require('./lib/dns');
// /api/settings-import carries the config TABLES (10mb parser on the route). /api/internal-backup/upload
// is RAW encrypted binary (express.raw on the route) - both bypass the global 1mb json wrapper.
const BODY_PARSER_EXEMPT = new Set(['/api/settings-import', '/api/internal-backup/upload']);
// Express 5's parser leaves req.body undefined when a request has no JSON body - no Content-Type or
// another one, like the app's DELETE requests (Express 4 set {}). Keep {} so a handler that reads
// req.body.x answers its usual 400 instead of throwing.
// The public API (/api/v1, any letter case, with or without a trailing slash, as Express routes it)
// reads its body with its own smaller parser, after the API key was checked.
const API_V1_PATH = /^\/api\/v1(\/|$)/i;
app.use((req, res, next) => (BODY_PARSER_EXEMPT.has(req.path) || API_V1_PATH.test(req.path) || browserFiles.UPLOAD_CHUNK_PATH.test(req.path) ? next() : jsonBody1mb(req, res, (err) => {
    if (!err && req.body === undefined) req.body = {};
    next(err);
})));

// ─── Security headers (hand-rolled) ───
const HSTS_ON = String(process.env.BASE_URL || '').startsWith('https://');
app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (HSTS_ON) res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
    // The CSP has no path exemptions, Swagger UI at /api/docs included: it loads only its own
    // local scripts, and its inline <style> is allowed by style-src.
    // style-src allows inline because React components use style={} attributes.
    // Every asset (scripts, styles, fonts, images) is served by the app itself. connect-src
    // allows the NetBird management + signal hosts so the Troubleshoot page's
    // browser-side reachability checks (no-cors fetch) aren't killed by our own CSP.
    const dh = diagHosts();
    res.setHeader('Content-Security-Policy',
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
        + `img-src 'self' data:; font-src 'self' data:; connect-src 'self' https://${dh.management} https://${dh.signal}; `
        + "frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
    next();
});

// Constant-time string compare for secrets (timing-safe even on length mismatch).
function safeEqual(a, b) {
    const ab = Buffer.from(String(a || ''));
    const bb = Buffer.from(String(b || ''));
    return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

// Brute-force guard for the PUBLIC endpoints: only FAILED auth attempts count (legit
// webhook bursts are never throttled), per client IP, fixed window. In-memory - fine
// for the single-instance deployment this app targets.
const _authFails = new Map(); // ip → { count, reset }
function tooManyAuthFails(ip) {
    const now = Date.now();
    const e = _authFails.get(ip);
    return !!(e && now < e.reset && e.count >= 20);
}
function noteAuthFail(ip) {
    const now = Date.now();
    let e = _authFails.get(ip);
    if (!e || now >= e.reset) { e = { count: 0, reset: now + 10 * 60 * 1000 }; _authFails.set(ip, e); }
    e.count++;
    // Cap the map so a spoofed-IP flood can't grow memory unbounded.
    if (_authFails.size > 10000) {
        for (const [k, v] of _authFails) { if (now >= v.reset) _authFails.delete(k); }
        if (_authFails.size > 10000) _authFails.clear();
    }
}

// Each tenant's incoming webhook carries a UNIQUE link: the tenant id in the URL path
// (/api/webhook/t/<id> and /api/integrations/netbird-notifications/t/<id>); the main account uses
// the plain paths (/api/webhook, /api/integrations/netbird-notifications). Resolve + validate that
// account id: '' (no param) is always main; a non-empty id must be a real active tenant (else 404).
async function resolveWebhookAccount(acct) {
    const id = String(acct || '').trim();
    if (!id) return '';
    const ids = await listActiveTenantIds().catch(() => ['']); // includes '' + every active tenant
    return ids.includes(id) ? id : null; // null → unknown tenant
}

// Constant-time Bearer check against the account's expected token (empty = open - no auth required).
// Returns true when authenticated; on failure it sends the response itself and returns false. The
// token is checked first, so the correct token always works; only FAILED attempts consult and count
// toward the per-IP throttle (legit webhook bursts are never throttled).
function checkWebhookAuth(req, res, expected) {
    if (!expected) return true;
    const authHeader = req.headers['authorization'];
    if (authHeader && safeEqual(authHeader.replace(/^Bearer\s+/i, ''), expected)) return true;
    if (tooManyAuthFails(req.ip)) { res.status(429).json({ error: 'Too many failed attempts - try again later' }); return false; }
    noteAuthFail(req.ip);
    if (!authHeader) res.status(401).json({ error: 'Missing Authorization header' });
    else res.status(403).json({ error: 'Invalid token' });
    return false;
}

// ────────────── Traffic Noise Filter (DB-backed; managed in Settings) ──────────────
// isNoiseTraffic (live payload) and eventMatchesFilters (stored row) moved into lib/events.js and
// are imported above: the opt-in Traffic Events API pull in db.js must drop exactly the same
// traffic as this webhook receiver, and db.js can never require server.js. One implementation.

// Admin events: numeric ID (or string of digits). Traffic: UUID string.
function isAdminEvent(payload) {
    const id = payload.ID;
    if (typeof id === 'number') return true;
    if (typeof id === 'string' && /^\d+$/.test(id)) return true;
    return false;
}

// ══════════════ PUBLIC ROUTES (no login) ══════════════

// ────────────── NetBird Notifications Webhook ──────────────
// NetBird's account notifications (dashboard → Settings → Notifications → Webhook):
// routing peer disconnected/deleted, pending approvals, IdP/EDR sync token expiry.
// Point NetBird at <app>/api/integrations/netbird-notifications (main) or …/t/<tenantId> (a
// managed tenant), with that account's own Bearer token. Stored + forwarded to the Telegram
// alerts topic; the Troubleshoot page and the dashboard surface the still-relevant ones.
async function notifReceiver(req, res) {
    let acct;
    try { acct = await resolveWebhookAccount(req.params.acct); } catch { acct = null; }
    if (acct === null) return res.status(404).json({ error: 'Unknown tenant' });
    // Auth + ingest both run in the resolved account so the token read and the stored rows match.
    const run = (fn) => acct ? runWithTenant(acct, fn) : fn();
    try {
        const expected = await run(() => getNotifWebhookToken());
        // Tenants are STRICT: no configured token = no ingestion (an open tenant receiver would
        // accept forged notices from anyone who learns the tenant id). Main keeps the legacy
        // optional-auth behavior for backward compatibility.
        if (acct && !expected) return res.status(403).json({ error: 'No notifications webhook token configured for this tenant' });
        if (!checkWebhookAuth(req, res, expected)) return; // response already sent
        await run(async () => { res.json(await ingestNbNotification(req.body || {})); });
    } catch (err) {
        console.error('Error ingesting NetBird notification:', err.message);
        if (!res.headersSent) res.status(500).json({ error: 'Internal server error' });
    }
}
app.post('/api/integrations/netbird-notifications', notifReceiver);
app.post('/api/integrations/netbird-notifications/t/:acct', notifReceiver);

// ────────────── Webhook Endpoint ──────────────
const recordDelivery = () => noteWebhookDelivery().catch((e) => console.error('[Webhook] could not record the delivery:', e.message));

async function webhookReceiver(req, res) {
    let acct;
    try { acct = await resolveWebhookAccount(req.params.acct); } catch { acct = null; }
    if (acct === null) return res.status(404).json({ error: 'Unknown tenant' });
    const run = (fn) => acct ? runWithTenant(acct, fn) : fn();
    const handle = async () => {
        const payload = req.body;

        if (!payload || payload.ID === undefined || payload.ID === null) {
            return res.status(400).json({ error: 'Invalid payload: missing ID field' });
        }

        if (isAdminEvent(payload)) {
            await addAdminEvent(payload);
            await recordDelivery();
            // Keep the users cache warm so initiator_id resolves to a name/email
            ensureUsersFresh().catch(err => console.error('User refresh error:', err.message));
            console.log(`[${new Date().toISOString()}] Admin event received: ${payload.ID} (${payload.Message})`);
            return res.status(200).json({ status: 'ok', id: payload.ID, admin: true });
        }

        // Filter out broadcast/keepalive noise + user-defined rules
        if (await isNoiseTraffic(payload)) {
            await recordDelivery();
            return res.status(200).json({ status: 'ok', filtered: true });
        }

        await addEvent(payload);
        await recordDelivery();

        // Keep the users cache warm so user_id resolves to a name/email
        ensureUsersFresh().catch(err => console.error('User refresh error:', err.message));

        console.log(`[${new Date().toISOString()}] Event received: ${payload.ID} (${payload.Message})`);
        res.status(200).json({ status: 'ok', id: payload.ID });
    };
    try {
        const expected = await run(() => getWebhookToken());
        // Tenants are STRICT: no token = no ingestion (see notifReceiver). Main keeps legacy optional auth.
        if (acct && !expected) return res.status(403).json({ error: 'No webhook token configured for this tenant' });
        if (!checkWebhookAuth(req, res, expected)) return; // response already sent
        await run(handle);
    } catch (err) {
        console.error('Error processing webhook:', err.message);
        if (!res.headersSent) res.status(500).json({ error: 'Internal server error' });
    }
}
app.post('/api/webhook', webhookReceiver);
app.post('/api/webhook/t/:acct', webhookReceiver);

// Health check (kept public for uptime probes). During a zero-downtime update docker rollout runs
// the service's pre-stop hook in the old container (label docker-rollout.pre-stop-hook, see the
// README): it creates DRAIN_FILE, this answers 503, and the reverse proxy's own health check stops
// sending requests here before the container is stopped. start() removes a marker left by an
// interrupted update and then looks for the marker 4 times a second; a request never touches the
// file system (the probe is not rate limited).
const DRAIN_FILE = '/tmp/drain';
let _draining = false;
app.get('/api/health', (req, res) => {
    if (_draining) return res.status(503).json({ status: 'draining', timestamp: new Date().toISOString() });
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

let _settingsCheckFailedLogAt = 0;
function settingsCurrent() {
    return ensureSettingsCurrent().then(() => true, (err) => {
        if (Date.now() - _settingsCheckFailedLogAt >= 60000) {
            _settingsCheckFailedLogAt = Date.now();
            console.warn('[settings] could not check for changes made on another instance:', err.message);
        }
        return false;
    });
}
app.use((req, res, next) => {
    settingsCurrent().then((current) => {
        if (current || !/^\/api(\/|$)/i.test(req.path)) return next();
        res.status(503).json({ error: "The app couldn't load its current settings. Try again in a moment.", code: 'SETTINGS_UNAVAILABLE' });
    });
});

// The "Signing in" page's script (see "One login at a time"), public because that page is shown
// to signed-out visitors; the CSP allows only same-origin scripts. It reloads the page every 2 s
// while the tab is visible; a hidden tab waits until it is shown, so a tab in the
// background never starts a login of its own. It stops once a link is clicked, so a reload can't
// abort "Sign in here instead".
app.get('/login-wait.js', (req, res) => {
    res.type('application/javascript').set('Cache-Control', 'public, max-age=86400').send(
        "var t,s=false;function v(){return document.visibilityState!=='hidden'}" +
        "function a(){clearTimeout(t);if(!s&&v())t=setTimeout(function(){if(!s&&v())location.replace(location.href)},2000)}" +
        "a();document.addEventListener('visibilitychange',a);" +
        "document.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('a')){s=true;clearTimeout(t)}});");
});

// Telegram webhook - receives inline-button presses (callback_query). Public (Telegram can't
// log in), but authenticated by the secret token Telegram echoes in a header, and each press is
// re-checked against the approver allow-list inside handleTelegramCallback.
app.post('/api/integrations/telegram/callback', async (req, res) => {
    try {
        const secret = getTelegramWebhookSecret();
        // No secret is stored until the webhook is registered, so nothing can prove the update came from Telegram.
        if (!secret) return res.status(403).json({ error: 'forbidden' });
        // The secret is checked first, so the right one always works; only a wrong one meets the throttle.
        if (!safeEqual(req.headers['x-telegram-bot-api-secret-token'], secret)) {
            if (tooManyAuthFails(req.ip)) return res.status(429).json({ error: 'too many attempts' });
            noteAuthFail(req.ip);
            return res.status(403).json({ error: 'forbidden' });
        }
        await handleTelegramCallback(req.body || {});
    } catch (e) {
        console.error('Telegram callback error:', e.message);
    }
    res.status(200).json({ ok: true });
});

// ─── Public API v1 (other systems, with an API key from Settings → API Keys) ───
// Registered before the login gate: a caller is a server with a key, not a signed-in browser. The
// key is checked from the headers first; only then is the per-key limit counted and the body read,
// by the router's own parser (the global one skips /api/v1, see BODY_PARSER_EXEMPT). The router's
// error handler never logs the error object: a parse error carries the raw body, which may hold
// passwords.
const apiKeysLib = require('./lib/api-keys');
const remoteAccessLib = require('./lib/remote-access');
const remoteBrowser = require('./lib/remote-browser');
const publicTenants = require('./lib/public-tenants');
const apiV1 = express.Router();
const apiV1IpLimiter = rateLimit(limiterOptions('apiv1'));
const apiKeyLimiter = rateLimit(limiterOptions('apikey'));
const apiV1JsonParser = express.json({ limit: '64kb' });
// Bodies are JSON only. Any other type (a form, for example) is refused by name, instead of being
// skipped by the parser and then reported as missing fields.
const apiV1Json = (req, res, next) => (req.is('application/json')
    ? apiV1JsonParser(req, res, next)
    : res.status(415).json({ error: 'Send the body as JSON (Content-Type: application/json).', code: 'UNSUPPORTED_MEDIA_TYPE' }));
const apiKeyAuth = (scope) => apiKeysLib.requireApiKey(scope, { tooManyAuthFails, noteAuthFail });
// Every /api/v1 request counts per client IP before its key is looked up; a valid key then counts
// per key, and only a call within both limits records the key's last use.
apiV1.use(apiV1IpLimiter);
apiV1.post('/remote-access/launch', apiKeyAuth('remote-access:launch'), apiKeyLimiter, apiKeysLib.recordKeyUse, apiV1Json, async (req, res) => {
    try {
        if (!AUTH_ENABLED) return res.status(403).json({ error: 'Browser remote access needs SSO sign-in.', code: 'NO_SSO' });
        const out = await remoteAccessLib.issueLaunch(req.apiKey, req.body || {});
        const base = String(process.env.BASE_URL || '').replace(/\/+$/, '') || `${req.protocol}://${req.get('host')}`;
        res.status(201).json({ url: `${base}/remote-access?launch=${out.ticket}`, expiresAt: out.expiresAt, ...(out.resource ? { resource: out.resource } : {}) });
    } catch (e) {
        // Set when the refusal came after a resource was sent to NetBird for this request.
        const created = e.resourceCreated !== undefined ? { resourceCreated: e.resourceCreated } : {};
        if (e.status) return res.status(e.status).json({ error: e.message, code: e.code, ...created });
        console.error('[api v1] launch failed:', e.message);
        res.status(500).json({ error: 'Internal server error', code: 'INTERNAL', ...created });
    }
});
apiV1.get('/tenants', apiKeyAuth('tenants:read'), apiKeyLimiter, apiKeysLib.recordKeyUse, async (req, res) => {
    try {
        res.json(await publicTenants.listTenants(req.apiKey));
    } catch (e) {
        if (e.status) return res.status(e.status).json({ error: e.message, code: e.code });
        console.error('[api v1] tenants failed:', e.message);
        res.status(500).json({ error: 'Internal server error', code: 'INTERNAL' });
    }
});
apiV1.use((req, res) => res.status(404).json({ error: 'Not Found', code: 'NOT_FOUND' }));
// eslint-disable-next-line no-unused-vars
apiV1.use((err, req, res, next) => {
    const key = req.apiKey ? req.apiKey.prefix : '-';
    if (err && err.type === 'entity.parse.failed') {
        console.error(`[api v1] ${req.method} ${req.path} key=${key}: the body is not valid JSON`);
        return res.status(400).json({ error: 'The request body is not valid JSON.', code: 'BAD_JSON' });
    }
    if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'The request body is too large.', code: 'TOO_LARGE' });
    if (err && typeof err.status === 'number' && err.status >= 400 && err.status < 500) {
        return res.status(err.status).json({ error: 'The request could not be read.', code: 'BAD_REQUEST' });
    }
    console.error(`[api v1] ${req.method} ${req.path} key=${key}: ${(err && err.type) || (err && err.name) || 'error'}`);
    res.status(500).json({ error: 'Internal server error', code: 'INTERNAL' });
});
app.use('/api/v1', apiV1);

// ══════════════ RATE LIMITS + AUTH GATE - everything below is rate limited and requires login (when configured) ══════════════
// The routes above (webhook receivers, health probe, Telegram callback) are registered BEFORE
// every limiter, so they are never rate limited: the receivers must accept NetBird's and
// Telegram's event volume and are protected by their tokens plus the failed-token throttle.
// A GET that finds a login in flight only gets the "Signing in" page (or goes on signed in): it
// can't start a login at the provider, so its reloads don't draw from the auth budget - which
// would otherwise run out and block the in-flight login's own /callback. /callback and /logout
// reach the provider and always count (checked on the routed path, whatever form the URL took).
const authLimiter = rateLimit(limiterOptions('auth', {
    skipAuth: (req) => req.method === 'GET' && !/^\/(callback|logout)(\/|$)/i.test(req.baseUrl + req.path) &&
        !forcedLogin(req) && loginInFlight(req),
}));
const apiLimiter = rateLimit(limiterOptions('api'));
const spaLimiter = rateLimit(limiterOptions('spa', { assetsDir: path.join(__dirname, 'public', 'assets') }));
// How often a failed OIDC callback restarts the login before it stops (see the error handler).
const MAX_LOGIN_RETRIES = 3;

// ── One login at a time per browser ──
// The library keeps a login's transaction in ONE cookie (auth_verification), so a login started
// while another is in flight overwrites it and breaks the first one - which is what happens when
// a session expires and every open tab is sent to sign in at once. A login start therefore sets
// login_pending (<id>.<started ms>), with the same id in the login's state; the callback of THAT
// login clears it, whether it succeeds or fails, and so does /logout. Another login start that
// finds it waits on a short page that reloads itself: once the first login finishes, the reload
// finds the session and goes on. The wait allows for a slow MFA prompt; the page also offers
// "Sign in here instead" (/login?force=1) for a login that was abandoned, and after
// LOGIN_PENDING_MS the tab starts its own anyway. A tab in the background never starts a login of
// its own (the SPA's 401 handling and the page's reload script wait until it is shown), so a
// sign-in page nobody sees doesn't hold up the tab in front. Taking over sooner is not an option:
// the library keeps one transaction per browser, so two logins in flight break each other. Over
// HTTPS the cookie is __Host- prefixed, so a sibling subdomain can't plant one; a start time in
// the future is ignored.
const LOGIN_PENDING_SECURE = /^https:/i.test(process.env.BASE_URL || '');
const LOGIN_PENDING_COOKIE = LOGIN_PENDING_SECURE ? '__Host-login_pending' : 'login_pending';
const LOGIN_PENDING_MS = 120_000;
const loginPendingCookieOptions = () => ({ httpOnly: true, sameSite: 'lax', secure: LOGIN_PENDING_SECURE, path: '/' });
function readLoginPending(req) {
    for (const part of String(req.headers.cookie || '').split(/;\s*/)) {
        const eq = part.indexOf('=');
        if (part.slice(0, eq) !== LOGIN_PENDING_COOKIE) continue;
        const m = /^([A-Za-z0-9_-]+)\.(\d{1,15})$/.exec(part.slice(eq + 1));
        if (m) return { id: m[1], startedAt: Number(m[2]) };
    }
    return null;
}
function loginInFlight(req) {
    const pending = readLoginPending(req);
    if (!pending) return false;
    const age = Date.now() - pending.startedAt;
    return age >= 0 && age < LOGIN_PENDING_MS;
}
// On the routed path, so it also matches where the limiter is mounted on /login itself.
const isLoginPath = (req) => /^\/login\/?$/i.test(req.baseUrl + req.path);
// "Sign in here instead": starts a login even while another is in flight.
const forcedLogin = (req) => isLoginPath(req) && req.query.force === '1';
// Is this a page the user opens (a top-level page load), the only kind of request that can carry
// a login through the provider and back? A script, image or fetch() of a page whose session ended
// is not: when one started a login, it set an in-flight mark that no callback would ever clear,
// so the page's own sign-in then waited on it. Browsers say what a request is in the Fetch
// Metadata headers (absent from older browsers and non-browser clients); a page load also asks
// for text/html by name, while a subresource asks for */* or its own type. A speculative load
// (prefetch or prerender) is not one either: it may never be shown. requiresAuth() itself sends a
// request to the provider only when req.accepts('html'), so a page load must pass that too, or
// it would mark a login in flight that never starts.
// Quoted parameter values may hold commas and media types of their own, so they are dropped
// (one pass, no regex: the header is client input). An unterminated quote drops the rest.
function withoutQuotedValues(s) {
    let out = '';
    let quoted = false;
    for (let i = 0; i < s.length; i++) {
        const c = s[i];
        if (quoted) {
            if (c === '\\') i++;
            else if (c === '"') { quoted = false; out += '""'; }
        } else if (c === '"') {
            quoted = true;
        } else {
            out += c;
        }
    }
    return out;
}
function acceptsHtmlByName(req) {
    const accept = withoutQuotedValues(String(req.headers.accept || ''));
    return !!req.accepts('html') && accept.split(',').some((part) => {
        const [type, ...params] = part.split(';').map((s) => s.trim().toLowerCase());
        const q = params.find((p) => p.startsWith('q='));
        return type === 'text/html' && (!q || Number(q.slice(2)) > 0);
    });
}
function isPageLoad(req) {
    const mode = req.get('sec-fetch-mode');
    const dest = req.get('sec-fetch-dest');
    if ((mode && mode !== 'navigate') || (dest && dest !== 'document')) return false;
    if (/prefetch|prerender/i.test(`${req.get('sec-purpose') || ''} ${req.get('purpose') || ''}`)) return false;
    return acceptsHtmlByName(req);
}
// Would this request start a login at the provider? Signed out: a page load (any method), which
// requiresAuth() sends to the provider; any other signed-out request is refused with 401 before
// it (see the gate). Signed in: only GET /login (HEAD is routed there too), when the session
// fails the in-app caps (see the /login route).
function startsLogin(req) {
    if (!req.oidc.isAuthenticated()) return isPageLoad(req);
    return (req.method === 'GET' || req.method === 'HEAD') && isLoginPath(req) && !sessionPassesCaps(req);
}
// The answer to a signed-out request that can't sign in (an API call, a script, an image): 401,
// which the SPA answers by sending the page to /login. Never cached: assets are otherwise cached
// for good.
function sendSignInRequired(req, res) {
    res.set('Cache-Control', 'no-store');
    if (req.path.startsWith('/api/')) return res.status(401).json({ error: 'Sign in required' });
    return res.status(401).type('text/plain').send('Sign in required');
}
// The "Signing in" page: reloads itself (/login-wait.js; a meta refresh without JavaScript);
// "Sign in here instead" forces a login from this tab.
function loginWaitPage(req) {
    const page = isLoginPath(req) ? String(req.query.returnTo || '/') : req.originalUrl;
    const force = `/login?force=1&returnTo=${encodeURIComponent(page.startsWith('/') ? page : '/')}`.replace(/&/g, '&amp;');
    // An empty icon, so the browser doesn't fetch /favicon.ico for this page.
    return '<!doctype html><meta charset="utf-8"><title>Signing in…</title><link rel="icon" href="data:,">' +
        '<noscript><meta http-equiv="refresh" content="2"></noscript>' +
        '<p>Signing in…</p>' +
        // ?v=2 skips a cached copy of the earlier script, which reloaded hidden tabs too.
        `<p><a href="${force}">Sign in here instead</a></p><script src="/login-wait.js?v=2"></script>`;
}
// The decoded OIDC state of a /callback request ({} when missing or not ours).
function callbackState(req) {
    try {
        const state = JSON.parse(Buffer.from(String(req.query.state || ''), 'base64url').toString());
        return state && typeof state === 'object' ? state : {};
    } catch {
        return {};
    }
}

if (AUTH_ENABLED) {
    // Per client IP, before the OIDC middleware below handles /callback and /logout itself.
    app.use(['/login', '/callback', '/logout'], authLimiter);
    // A login's own callback (success or failure), or a logout, ends its in-flight mark - see "One
    // login at a time".
    app.use('/callback', (req, res, next) => {
        const pending = readLoginPending(req);
        if (pending && callbackState(req).lid === pending.id) res.clearCookie(LOGIN_PENDING_COOKIE, loginPendingCookieOptions());
        next();
    });
    app.use('/logout', (req, res, next) => {
        if (readLoginPending(req)) res.clearCookie(LOGIN_PENDING_COOKIE, loginPendingCookieOptions());
        next();
    });
    app.use(auth({
        // Identity only here: login is enforced by requiresAuth() below, after the rate limiters
        // (they key on the signed-in user, which this middleware resolves).
        authRequired: false,
        idpLogout: true,
        auth0Logout: false,
        issuerBaseURL: process.env.OIDC_ISSUER_BASE_URL,
        baseURL: process.env.BASE_URL,
        clientID: process.env.OIDC_CLIENT_ID,
        clientSecret: process.env.OIDC_CLIENT_SECRET,
        secret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
        // Explicit hardening: SameSite=Lax means the session cookie is NOT sent on cross-site
        // requests, which blocks CSRF on the cookie-authenticated API. httpOnly keeps it out of JS.
        // These durations are HARD CEILINGS only - the effective (shorter) idle/absolute limits
        // are configured in-app (Settings → Security) and enforced by the middleware below.
        session: {
            rolling: true,
            rollingDuration: 24 * 3600,
            absoluteDuration: 7 * 24 * 3600,
            cookie: { httpOnly: true, sameSite: 'Lax' },
        },
        authorizationParams: {
            response_type: 'code',
            scope: 'openid profile email',
        },
        // The built-in /login ignores query params and always returns to '/', which dumped
        // users on Home after every re-login. Disabled here; the custom route below honors
        // a (strictly validated) ?returnTo= so the SPA sends users back where they were.
        routes: { login: false },
        // The library's default state ({ returnTo }), plus the retry count of a login restarted by
        // the error handler after a failed callback (/login?retry=N), so the restarts are bounded,
        // and the login's in-flight id (see "One login at a time").
        getLoginState: (req, options) => {
            const retry = req.path === '/login' ? Number.parseInt(req.query.retry, 10) : 0;
            return {
                returnTo: options.returnTo || req.originalUrl,
                ...(retry >= 1 && retry <= MAX_LOGIN_RETRIES ? { retry } : {}),
                ...(req.loginId ? { lid: req.loginId } : {}),
            };
        },
    }));
}

// Keyed by the signed-in user, else by client IP (always by IP without SSO).
app.use('/api', apiLimiter);
app.use(spaLimiter);

const sendInstallFile = (name) => (req, res) => res.sendFile(path.join(__dirname, 'public', name), { maxAge: '1d' }, (err) => {
    if (err && !res.headersSent) res.sendStatus(404);
});
app.get('/manifest.webmanifest', sendInstallFile('manifest.webmanifest'));
app.get('/favicon-192.png', sendInstallFile('favicon-192.png'));
app.get('/favicon.png', sendInstallFile('favicon.png'));

if (AUTH_ENABLED) {
    // Equivalent to auth()'s authRequired: true - every route below requires login. A visitor who is
    // not signed in is sent to login (a page load, see isPageLoad) or refused with 401 here, before
    // requiresAuth() could send a subresource to the provider. Only a request that would start a
    // login draws from the per-IP auth budget, so these automatic login starts can't bypass the
    // /login limit. A refused request is not charged: the 401s of several tabs whose session ended
    // must not use up the budget of the login they lead to.
    app.use((req, res, next) => (req.oidc.isAuthenticated() || startsLogin(req) ? next() : sendSignInRequired(req, res)));
    app.use((req, res, next) => (startsLogin(req) ? authLimiter(req, res, next) : next()));
    // One login at a time per browser (see above), wherever a login would start.
    app.use((req, res, next) => {
        if (!startsLogin(req)) return next();
        // A forced login doesn't wait, but marks itself like any other: other tabs then wait for
        // IT, and its own callback (or failure) ends the mark.
        if (loginInFlight(req) && !forcedLogin(req)) {
            res.set('Cache-Control', 'no-store');
            return res.status(200).type('html').send(loginWaitPage(req));
        }
        req.loginId = crypto.randomBytes(9).toString('base64url');
        res.cookie(LOGIN_PENDING_COOKIE, `${req.loginId}.${Date.now()}`, { ...loginPendingCookieOptions(), maxAge: LOGIN_PENDING_MS });
        next();
    });
    app.use(requiresAuth());

    app.get('/login', (req, res) => {
        // Same-app PATHS only, checked against a fixed origin (BASE_URL's, never the Host or
        // X-Forwarded-* headers). Anything else falls back to Home (open-redirect guard).
        let origin = 'http://app.invalid';
        try { origin = new URL(process.env.BASE_URL).origin; } catch { /* keep the placeholder */ }
        const returnTo = safeReturnTo(req.query.returnTo, origin);
        // Already signed in (e.g. another tab finished logging in first)? Starting a NEW
        // OIDC transaction here would overwrite the auth_verification cookie of any login
        // still in flight elsewhere → PKCE mismatch (AADSTS501481) when it completes.
        // BUT only bounce back if the session also passes the in-app freshness caps below -
        // the API 401s a policy-expired session even though its cookie is still valid, so
        // bouncing one back would refresh-loop forever (SPA → 401 → /login → SPA → …).
        if (req.oidc && req.oidc.isAuthenticated() && sessionPassesCaps(req)) return res.redirect(returnTo);
        if (req.oidc && req.oidc.isAuthenticated()) req.appSession = undefined; // re-authenticate into a new session
        res.oidc.login({ returnTo });
    });

    // Session exposure limits (Settings → Security): a rolling IDLE timeout for everyone, an
    // ABSOLUTE cap for regular users and a stricter one for admins. Absolute age is measured by
    // the ID token's `iat` - stamped at the actual login and NOT extended by activity - so past
    // a cap a real re-authentication is required: the stale cookie is dropped and the API answers
    // 401, which the SPA turns into a redirect to /login. Idle time is tracked per login session
    // (oid+iat) in memory - a restart just restarts the idle clock, never extends a cap.
    const _sessionSeen = new Map(); // `${oid}|${iat}` → last-activity ms
    // Sessions the API ended (idle or cap), or that /login found idle, stay ended even if the
    // limits are loosened later.
    // Pruned after 7 days: the session cookie cannot outlive absoluteDuration (7 d) from login.
    const _sessionEnded = new Map(); // `${oid}|${iat}` → ended-at ms
    const lastActivity = (req, key) => Math.max(Number(req.appSession && req.appSession.lastActivity) || 0, _sessionSeen.get(key) || 0) || undefined;
    const endSession = (key, nowMs) => {
        if (!_sessionEnded.has(key)) _sessionEnded.set(key, nowMs);
        if (_sessionEnded.size > 5000) {
            for (const [k, v] of _sessionEnded) if (nowMs - v > 7 * 86400_000) _sessionEnded.delete(k);
        }
    };
    app.use('/api', async (req, res, next) => {
        try {
            if (!req.oidc || !req.oidc.isAuthenticated()) return next();
            const claims = req.oidc.idTokenClaims || {};
            const iat = claims.iat;
            if (!iat) return next();
            const sec = getSecurityConfig();
            const key = `${claims.oid || claims.sub || ''}|${iat}`;
            const nowMs = Date.now();
            const kill = (msg) => {
                _sessionSeen.delete(key);
                endSession(key, nowMs);
                req.appSession = undefined; // the session library then clears the cookie (and its chunks)
                return res.status(401).json({ error: msg });
            };
            if (_sessionEnded.has(key)) return kill('Session expired - please sign in again');
            // Idle timeout (everyone).
            const last = lastActivity(req, key);
            if (last && sec.sessionIdleHours > 0 && nowMs - last > sec.sessionIdleHours * 3600_000) {
                return kill('Session expired after inactivity - please sign in again');
            }
            _sessionSeen.set(key, nowMs);
            if (req.appSession) req.appSession.lastActivity = nowMs;
            if (_sessionSeen.size > 5000) { // prune long-gone sessions
                for (const [k, v] of _sessionSeen) if (nowMs - v > 7 * 86400_000) _sessionSeen.delete(k);
            }
            // Absolute caps.
            const ageHours = (nowMs / 1000 - Number(iat)) / 3600;
            if (sec.sessionMaxHours > 0 && ageHours > sec.sessionMaxHours) {
                return kill('Session expired - please sign in again');
            }
            if (sec.adminSessionMaxHours > 0 && ageHours > sec.adminSessionMaxHours) {
                // Set before the role lookup (which may fail): the tenant middleware calls this
                // instead of granting a Tenant Support user admin rights inside a tenant.
                req.adminSessionExpired = () => kill('Admin session expired - please sign in again');
                const viewer = await getViewer(req); // only resolved once past the admin threshold
                if (viewer.isAdmin) return kill('Admin session expired - please sign in again');
            }
            return next();
        } catch (err) {
            console.error('Session-limit check error:', err.message);
            return next();
        }
    });

    // Would the /api middleware above still accept this session? Used by /login to decide
    // whether an already-authenticated visitor may skip re-authentication. Conservative on
    // the admin cap (role lookup is async) - past it, EVERYONE re-authenticates.
    function sessionPassesCaps(req) {
        try {
            const claims = (req.oidc && req.oidc.idTokenClaims) || {};
            if (!claims.iat) return true;
            const sec = getSecurityConfig();
            const key = `${claims.oid || claims.sub || ''}|${claims.iat}`;
            if (_sessionEnded.has(key)) return false;
            const last = lastActivity(req, key);
            if (last && sec.sessionIdleHours > 0 && Date.now() - last > sec.sessionIdleHours * 3600_000) {
                endSession(key, Date.now());
                return false;
            }
            const ageHours = (Date.now() / 1000 - Number(claims.iat)) / 3600;
            if (sec.sessionMaxHours > 0 && ageHours > sec.sessionMaxHours) return false;
            if (sec.adminSessionMaxHours > 0 && ageHours > sec.adminSessionMaxHours) return false;
            return true;
        } catch { return false; }
    }
}

// ─── MSP tenant-mode middleware ───
// A request carrying X-Tenant-Account (sent by the frontend while "managing" an MSP tenant)
// runs its whole handler inside runWithTenant(): every NetBird API call transparently targets
// that tenant with its own token, with per-tenant cache slots. Admin-only; the id must be a real
// active tenant. TENANT_CTX_PREFIXES are the routes allowed to run IN tenant context - live
// NetBird management PLUS the now per-tenant stateful features (blocklist, event filtering,
// system health, cleanup, access profiles, network default profiles, resource conflicts,
// reverse-proxy config + LOGS, tenant NB events). The two /propagate endpoints sit under the
// filter-rules/blocklist prefixes but are main-only - their handlers reject a tenant-context call.
// Everything else (grants, requests, automations, history, settings) stays main-only
// and is refused in tenant mode. Scheduler jobs never pass here → always the main account.
const TENANT_CTX_PREFIXES = [
    '/api/peers', '/api/users', '/api/groups', '/api/netbird-groups',
    // Setup-key creation is part of the Add Peer (server) flow - an MSP must be able to enroll
    // a CUSTOMER's server while managing that tenant, so it runs IN tenant context.
    '/api/setup-keys',
    '/api/networks', '/api/policies', '/api/posture-checks', '/api/dns',
    '/api/blocklist', '/api/filter-rules', '/api/system-health', '/api/ingestion-health',
    // NetBird Cloud status is the same for every account; the dashboard shows it in tenant mode too.
    '/api/netbird-cloud-status',
    '/api/cleanup-scan', '/api/access-profiles',
    '/api/network-default-profiles', '/api/resource-conflicts',
    '/api/reverse-proxy-status', '/api/reverse-proxy-domains',
    '/api/reverse-proxy-services', '/api/reverse-proxy-target-options',
    '/api/reverse-proxy-logs',
    '/api/admin-logs', '/api/logs', '/api/stats', '/api/audit', '/api/ip-history',
    // Global search (⌘K) - every data source it reads (usage, grants, peers, groups, users,
    // profiles, rproxy) is context-aware, so in tenant mode it searches the tenant's data.
    '/api/search',
    // Manual refresh: in tenant context it force-refreshes the TENANT's peers/users mirrors
    // (ensure*Fresh run inside runWithTenant) - without this the Peers refresh button 403'd
    // silently in tenant mode and a just-enrolled peer only appeared after the 10-min TTL.
    '/api/refresh',
    // Now per-tenant app-owned features (U4): their CRUD + the grant modal's target search all
    // act on the tenant's OWN rows / usage data, so they run IN context. request-targets pulls
    // targets from the tenant's own usage; automations/grants/recurring/recert are tnt()-scoped.
    '/api/temporary-access', '/api/recurring-access', '/api/recertification',
    '/api/automations', '/api/request-targets',
    // Access Check reads the tenant's own NetBird state and grant rows (read-only).
    '/api/access-check',
    // Per-tenant app configuration exposed in Settings while managing a tenant: the tenant's own
    // incoming-webhook tokens + endpoint URL, its own event-retention window, and its own Telegram
    // (bot/chat/topics/events + test-send + create-topics - the tenant reads/writes ITS OWN config;
    // the tenantActivity mirror toggle is main-only and never returned in this context). The
    // main-only /telegram/webhook register + /telegram/callback receiver are guarded in-handler.
    // The rest of Settings (and all of security-config) stays main-only.
    '/api/integrations/webhook', '/api/data-retention', '/api/integrations/telegram',
    // Automatic EDR bypass rules are PER ACCOUNT (a tenant's rules act on the tenant's own
    // peers, evaluated inside that tenant's peers sync), so the config runs IN tenant context.
    '/api/edr-auto-bypass',
    // The Traffic Events API pull is a per-account opt-in (own setting, own cursor, own status),
    // configured on the same Settings page - so it runs IN tenant context like the tokens above.
    '/api/traffic-pull',
    // The Audit Events API pull is the same per-account opt-in for admin/audit events - same reason.
    '/api/audit-pull',
    // The LIVE NetBird account-settings editor edits the CURRENT account's own settings - so while
    // managing a tenant it must target THAT tenant's account (getAccountSettings + the accounts write
    // are ALS-aware). Distinct from /api/tenant-defaults (the main-only seed template for NEW tenants).
    '/api/netbird-settings',
    // Per-tenant dashboard + Troubleshoot reads: the billing tile, Known Issues and the whole
    // Troubleshoot page show the tenant's OWN data - getBillingSummary / getNbNotices and the
    // diagnose* helpers (device/target/address/whoami) are all tnt()-scoped or run their NetBird
    // reads through the active tenant context. The notices dismiss route shares this prefix by
    // design (admin dismiss of the tenant's own notice, scoped in dismissNbNotification).
    '/api/billing-summary', '/api/diagnostics',
];
// App-level reads that keep the UI alive in tenant mode - run WITHOUT tenant context.
// /api/ad-groups is the MSP's own Entra directory (shared across every tenant), so it resolves
// the same people regardless of the account being managed - a PLAIN (no-context) read.
// /api/tenant-defaults is main-account-only (the defaults profile the seeding/drift read). It is
// listed here so the tenant middleware passes it through to the route's explicit 400 guard rather
// than 403'ing it - the handler rejects any X-Tenant-Account with 400.
// /api/msp-digest is main-account-only (like /api/tenant-defaults): listed here so the middleware
// passes it through to the route's explicit 400 guard rather than 403'ing an X-Tenant-Account call.
// (/api/msp/fleet-report is already covered by the '/api/msp' prefix.)
// /api/locations is account-independent reference data (country/city lists for geo posture and
// proxy rules) - served without tenant context so the pickers work while managing a tenant.
const TENANT_PLAIN_PREFIXES = ['/api/msp', '/api/msp-digest', '/api/me', '/api/app-config', '/api/peer-tags', '/api/ad-groups', '/api/tenant-defaults', '/api/locations'];
let _tenantIds = { at: 0, ids: new Set() };
app.use('/api', async (req, res, next) => {
    const tenantId = String(req.headers['x-tenant-account'] || '').trim();
    if (!tenantId) return next();
    const p = '/api' + req.path;
    const hit = (list) => list.some(x => p === x || p.startsWith(x + '/'));
    // Templates are GLOBAL resource-creation presets - read-only pass-through without ctx
    // (template WRITES stay blocked in tenant mode). Blocklist is now fully tenant-scoped and
    // runs IN context, so it is no longer skipped here.
    if (hit(TENANT_PLAIN_PREFIXES) || (req.method === 'GET' && hit(['/api/templates']))) return next();
    try {
        const viewer = await getViewer(req);
        // Tenant mode is open to admins and to non-admin holders of tenants.support.
        if (!viewer.isAdmin && !viewer.perms?.['tenants.support']) return res.status(403).json({ error: 'Forbidden - tenant mode is admin-only' });
        if (!hit(TENANT_CTX_PREFIXES)) return res.status(403).json({ error: 'Not available while managing a tenant' });
        // Support elevation: a non-admin tenants.support holder operates as admin WITHIN this
        // validated in-context request only. The flag is set ONLY after the allowlist check passes,
        // so it never covers TENANT_PLAIN_PREFIXES (e.g. /api/msp CRUD) or a headerless request -
        // getViewer returns an elevated per-request copy that keeps the real identity for audits.
        // Admin rights follow the Admin Session Cap, so past it the session ends as an admin's would.
        if (!viewer.isAdmin) {
            if (req.adminSessionExpired) return req.adminSessionExpired();
            req.tenantSupportAdmin = true;
        }
        // Validate against the SWITCHER list (the official dashboard's own switch source) plus
        // the tenants list (60s cache) - a stale/foreign id is refused. Any linked tenant is
        // manageable - including pending-verification ones; only 'invited' is not.
        if (Date.now() - _tenantIds.at > 60_000) {
            const [sw, list] = await Promise.all([
                listMspSwitcher().catch(() => []),
                listMspTenants({ withUsage: false }).catch(() => []),
            ]);
            const ids = new Set();
            for (const t of sw) { ids.add(t.id); if (t.accountId) ids.add(t.accountId); }
            for (const t of list) if (String(t.status).toLowerCase() !== 'invited') ids.add(t.id);
            _tenantIds = { at: Date.now(), ids };
        }
        if (!_tenantIds.ids.has(tenantId)) return res.status(403).json({ error: 'Unknown or inactive tenant' });
        // The calls of this request would be refused one by one (lib/netbird.js); this says why first.
        const denied = await tenantAccessError(tenantId);
        if (denied) return res.status(502).json({ error: denied });
        return runWithTenant(tenantId, () => next());
    } catch (err) {
        console.error('Tenant middleware error:', err.message);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

// Resolve the current viewer (logged-in user) → identity + role.
// Without SSO configured, everyone is treated as an admin (open access, legacy behavior).
// opts.refresh: false resolves from the users and peers mirror as it is, without refreshing it first
// (a passive read, such as the Remote Access status line). That viewer is not kept on the request.
async function getViewer(req, { refresh = true } = {}) {
    // Support elevation: req.tenantSupportAdmin is set by the tenant middleware ONLY on an
    // allowlisted in-context request by a non-admin tenants.support holder. It grants admin
    // rights WITHIN that request without polluting the cached real viewer - identity fields
    // (oid/user_id/name/email) stay intact so audits record the real user. The copy is fresh
    // per call, so a shared/cached viewer is never mutated.
    const elevate = (v) => (req.tenantSupportAdmin && v && !v.isAdmin) ? { ...v, isAdmin: true } : v;
    if (req._viewer) return elevate(req._viewer);
    if (!AUTH_ENABLED) {
        req._viewer = { authEnabled: false, isAdmin: true, canApprove: true, oid: null, user_id: null, name: '', email: '', role: '', groups: [], perms: resolveFeaturePerms({ isAdmin: true }) };
        return elevate(req._viewer);
    }
    const claims = (req.oidc && req.oidc.user) || {};
    const oid = claims.oid || claims.sub || '';
    const email = claims.email || claims.preferred_username || claims.upn || '';
    if (refresh) await Promise.all([ensureUsersFresh().catch(() => { }), ensurePeersFresh().catch(() => { })]);
    const v = await resolveViewer(oid, email);
    // A user blocked in NetBird holds no role, groups or permissions here. Direct per-user grants
    // and delegations count only for an existing, unblocked NetBird user (`live`).
    const blocked = !!(v && v.blocked);
    const live = v && !blocked ? v : null;
    const role = v ? (v.role || '') : '';
    // AD group membership (Microsoft Graph) - admin if in the configured admin group
    const adGroups = blocked ? [] : await fetchUserGroups(oid).catch(() => []);
    const isAdmin = role === 'owner' || role === 'admin' || (!!ADMIN_GROUP_ID && adGroups.includes(ADMIN_GROUP_ID));

    // Groups used for network-edit grants AND approver / auto-approval matching. Grants and rules
    // are stored as the bare group id (Azure AD object id / native NetBird group id). We collect
    // the viewer's group memberships from every available source and also add each id's
    // "…|<suffix>" form, so a match works regardless of which id shape was stored:
    //   1. Microsoft Graph transitive memberships (if consented/available)
    //   2. their NetBird user.auto_groups (IdP-synced groups)
    //   3. groups their PEERS belong to (native groups like a Support Department)
    const netbirdGroups = (v && v.auto_groups) || [];
    const peerGroups = blocked ? [] : await getUserPeerGroupIds(v ? v.user_id : null, oid).catch(() => []);
    const allNb = [...netbirdGroups, ...peerGroups];
    const groups = [...new Set([
        ...adGroups,
        ...allNb,
        ...allNb.map(g => String(g).split('|').pop()),
    ].filter(Boolean))];

    // Approvers can approve/deny access requests WITHOUT being admins. Match the full group set
    // (same as the picker in Settings → Approvals) so native NetBird groups work, not just Graph.
    // A time-boxed DELEGATION (Settings → Approvals → Delegation) also grants approval rights
    // while its date window is active - for covering an approver's vacation.
    const canApprove = isAdmin || getApproverGroupIds().some(g => groups.includes(g))
        || (!!live && await isActiveDelegate({ oid, userId: live.user_id, email }));

    const viewer = {
        authEnabled: true,
        isAdmin,
        canApprove,
        // Blocked in NetBird: holds no groups or permissions here (see above).
        blocked,
        role,
        oid,
        user_id: v ? v.user_id : null,
        name: (v && v.name) || claims.name || email,
        email: (v && v.email) || email,
        signInName: String(claims.preferred_username || (v && v.email) || email).split('@')[0],
        groups,
        adGroups,
        netbirdGroups,
        peerGroups,
        // Fine-grained feature permissions (admins get everything).
        perms: resolveFeaturePerms({ isAdmin, userId: live ? live.user_id : null, oid: live ? oid : '', email: live ? (live.email || email) : '', groups }),
    };
    if (refresh) req._viewer = viewer;
    return elevate(viewer);
}

// Middleware: admins, or holders of the given feature permission (Settings → Permissions).
function requirePerm(perm) {
    return async (req, res, next) => {
        try {
            const viewer = await getViewer(req);
            if (viewer.isAdmin || (viewer.perms && viewer.perms[perm])) return next();
            return res.status(403).json({ error: 'Forbidden' });
        } catch (err) {
            console.error('Authorization error:', err.message);
            res.status(500).json({ error: 'Internal server error' });
        }
    };
}

// Middleware: only admins (NetBird owner/admin, or AD admin group) may proceed
async function requireAdmin(req, res, next) {
    try {
        const viewer = await getViewer(req);
        if (!viewer.isAdmin) return res.status(403).json({ error: 'Forbidden - admin access required' });
        next();
    } catch (err) {
        console.error('Authorization error:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
}

// Middleware: admins OR designated approvers (Entra approver group) - for handling access requests.
async function requireApprover(req, res, next) {
    try {
        const viewer = await getViewer(req);
        if (!viewer.canApprove) return res.status(403).json({ error: 'Forbidden - approver access required' });
        next();
    } catch (err) {
        console.error('Authorization error:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
}

// May this viewer scan/delete stored events? Admin AND on the EVENT_PURGE_ADMINS allow-list.
// Open mode (no SSO) is fully unauthenticated/admin, so it's allowed there too.
function canPurgeEvents(v) {
    if (!v.authEnabled) return true;
    const email = String(v.email || '').toLowerCase();
    return !!(v.isAdmin && email && EVENT_PURGE_ADMINS.includes(email));
}

async function requirePurgeAdmin(req, res, next) {
    try {
        const v = await getViewer(req);
        if (!canPurgeEvents(v)) return res.status(403).json({ error: 'Forbidden - not authorized to purge events' });
        next();
    } catch (err) {
        console.error('Authorization error:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
}

// Does the viewer belong to a granted group? `needEdit` requires an 'edit' grant;
// otherwise any grant ('edit' or 'view') counts. Grants are [{ id, access }].
function hasGrant(viewer, networkId, grants, needEdit) {
    const granted = (grants && grants[networkId]) || [];
    const mine = new Set(viewer.groups || []);
    // Match either the stored id directly or its "…|<oid>" suffix (both sides normalized).
    return granted.some(g => {
        if (needEdit && g.access !== 'edit') return false;
        // 'source' rows are grantable-as-policy-source ONLY - they confer no view/edit.
        if (g.access === 'source') return false;
        return mine.has(g.id) || mine.has(String(g.id).split('|').pop());
    });
}

// Can this viewer edit a network? Admins → all; others → if one of their AD groups has
// an 'edit' grant.
// The 'networks.manage' feature permission = admin-grade access to ALL networks (list, edit
// resources/routers, create/rename/delete networks) - without any other admin rights.
function managesNetworks(viewer) {
    return !!(viewer && viewer.perms && viewer.perms['networks.manage']);
}
function canEditNetwork(viewer, networkId, grants) {
    return viewer.isAdmin || managesNetworks(viewer) || hasGrant(viewer, networkId, grants, true);
}

function peerListOwner(viewer) {
    const p = viewer.perms || {};
    return (viewer.isAdmin || p['peers.all'] || p['networks.manage']) ? null : (viewer.oid || '__no_match__');
}

// Middleware: network editors - admins, 'networks.manage' holders, or members of a group with an
// 'edit' grant on at least one existing network - plus holders of any feature permission given.
function requireNetworkEditor(...perms) {
    return async (req, res, next) => {
        try {
            const viewer = await getViewer(req);
            if (viewer.isAdmin || managesNetworks(viewer) || perms.some(p => viewer.perms && viewer.perms[p])) return next();
            const grants = await getAllGrants();
            const editable = new Set(Object.keys(grants).filter(id => hasGrant(viewer, id, grants, true)));
            // A grant can outlive its network, so only a network that still exists counts.
            if (editable.size && (await getNetworks()).some(n => editable.has(String(n.id)))) return next();
            return res.status(403).json({ error: 'Forbidden' });
        } catch (err) {
            console.error('Authorization error:', err.message);
            res.status(500).json({ error: 'Internal server error' });
        }
    };
}

// Can this viewer view a network (read-only or better)? Admins → all; others → any grant.
function canViewNetwork(viewer, networkId, grants) {
    return viewer.isAdmin || managesNetworks(viewer) || hasGrant(viewer, networkId, grants, false);
}

// App version - single source of truth is the project-root VERSION file, read by the
// backend at runtime (NOT bundled into the frontend), so a version bump needs no rebuild.
// Candidates cover dev (root is one level up) and Docker (VERSION copied beside server.js).
function readVersion() {
    const candidates = [
        path.join(__dirname, '..', 'VERSION'), // project root in dev
        path.join(__dirname, 'VERSION'),        // copied beside server.js in Docker
    ];
    for (const p of candidates) {
        try {
            const v = fs.readFileSync(p, 'utf8').trim();
            if (v) return v;
        } catch { /* try next candidate */ }
    }
    return '';
}

app.get('/version.txt', (req, res) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.type('text/plain').send(readVersion());
});

// ── Static frontend (gated by the auth middleware above) ──
// index.html must never be cached (so a rebuild is picked up immediately); the
// content-hashed /assets/* are safe to cache forever.
app.use(express.static(path.join(__dirname, 'public'), {
    setHeaders: (res, filePath) => {
        if (/[\\/](LICENSE|NOTICE)$/.test(filePath)) res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
    },
}));
app.use('/assets', (req, res) => res.status(404).end());

// ════════════════ API ENDPOINTS ════════════════

// Current logged-in user (for the frontend to tailor access)
app.get('/api/me', async (req, res) => {
    try {
        const v = await getViewer(req);
        const body = { authEnabled: v.authEnabled, isAdmin: v.isAdmin, canApprove: !!v.canApprove, canPurge: canPurgeEvents(v), perms: v.perms || {}, user_id: v.user_id, name: v.name, email: v.email, role: v.role, netbirdConfigured: netbirdApiConfigured(),
            remoteAccess: AUTH_ENABLED && remoteAccessAvailable() && !currentTenantAccount() && remoteAccessViewerOk(v) };
        // /api/me?debug=1 → "why am I (not) an admin": the viewer's own identity + the AD groups
        // resolved from Microsoft Graph, so an ADMIN_GROUP_ID mismatch or a missing/unconsented
        // Graph permission is immediately obvious. Returns only the caller's own data.
        if (req.query.debug) {
            const ag = v.adGroups || [];
            body.diag = {
                oid: v.oid || null,
                role: v.role || '(none)',
                adminViaRole: v.role === 'owner' || v.role === 'admin',
                graphConfigured: !!(process.env.OIDC_CLIENT_ID && process.env.OIDC_CLIENT_SECRET && process.env.OIDC_ISSUER_BASE_URL),
                adminGroupId: ADMIN_GROUP_ID || null,
                adGroupCount: ag.length,
                adGroups: ag,
                adminGroupMatched: !!(ADMIN_GROUP_ID && ag.includes(ADMIN_GROUP_ID)),
            };
            // Live Graph probe - surfaces the exact reason adGroups is empty (token failure,
            // 403 Authorization_RequestDenied, user-not-found, or genuinely 0 groups).
            body.graph = await graphGroupDiag(v.oid).catch((e) => ({ error: e.message }));
        }
        res.json(body);
    } catch (err) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

// App display config (name + timezone) - readable by any user (sidebar/title/log
// times); only admins can change it. An empty timeZone means "use the browser's zone".
const DEFAULT_APP_NAME = 'NetBird Control';

const DATE_FORMATS = ['med', 'dmy_med', 'iso', 'dmy', 'mdy'];

function isValidTimeZone(tz) {
    try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; }
    catch { return false; }
}

// Default name for a NEW per-resource policy. Placeholders: {resource} = the resource's
// name, {protocol} = TCP/UDP/ALL/ICMP. The admin can change the template in Settings.
const DEFAULT_POLICY_NAME_TEMPLATE = '{resource} Policy';

async function readAppConfig() {
    const [appName, timeZone, dateFormat, hour12, showResourceGroups, policyNameTemplate, policyNameTemplateShared, proxyDefaultDomain] = await Promise.all([
        getSetting('app_name'), getSetting('timezone'), getSetting('date_format'), getSetting('hour12'),
        getSetting('show_resource_groups'), getSetting('policy_name_template'), getSetting('policy_name_template_shared'), getSetting('proxy_default_domain'),
    ]);
    return {
        appName: appName || DEFAULT_APP_NAME,
        timeZone: timeZone || '',
        dateFormat: DATE_FORMATS.includes(dateFormat) ? dateFormat : 'med',
        hour12: hour12 !== 'false', // default 12-hour
        showResourceGroups: showResourceGroups !== 'false', // default shown
        policyNameTemplate: (policyNameTemplate || '').trim() || DEFAULT_POLICY_NAME_TEMPLATE,
        // Shared (multi-policy) resources keep per-policy identity - {service} = cleaned current name.
        policyNameTemplateShared: (policyNameTemplateShared || '').trim() || '{service}',
        proxyDefaultDomain: (proxyDefaultDomain || '').trim(), // '' = first available
    };
}

app.get('/api/app-config', async (req, res) => {
    try {
        res.json(await readAppConfig());
    } catch (err) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.put('/api/app-config', requireAdmin, async (req, res) => {
    try {
        const body = req.body || {};
        const before = await readAppConfig(); // snapshot, to record what actually changed (old → new)
        if (body.appName !== undefined) {
            const appName = String(body.appName || '').trim();
            if (!appName) return res.status(400).json({ error: 'Application name is required' });
            if (appName.length > 60) return res.status(400).json({ error: 'Application name is too long (max 60 characters)' });
            await setSetting('app_name', appName);
        }
        if (body.timeZone !== undefined) {
            const tz = String(body.timeZone || '').trim();
            if (tz && !isValidTimeZone(tz)) return res.status(400).json({ error: 'Invalid time zone' });
            await setSetting('timezone', tz); // '' = browser-local
        }
        if (body.dateFormat !== undefined) {
            const df = String(body.dateFormat || '').trim();
            if (!DATE_FORMATS.includes(df)) return res.status(400).json({ error: 'Invalid date format' });
            await setSetting('date_format', df);
        }
        if (body.hour12 !== undefined) {
            await setSetting('hour12', body.hour12 ? 'true' : 'false');
        }
        if (body.showResourceGroups !== undefined) {
            await setSetting('show_resource_groups', body.showResourceGroups ? 'true' : 'false');
        }
        if (body.policyNameTemplate !== undefined) {
            const tpl = String(body.policyNameTemplate || '').trim();
            if (tpl.length > 80) return res.status(400).json({ error: 'Policy name template is too long (max 80 characters)' });
            await setSetting('policy_name_template', tpl); // '' = default "{resource} Policy"
        }
        if (body.policyNameTemplateShared !== undefined) {
            const tpl = String(body.policyNameTemplateShared || '').trim();
            if (tpl.length > 80) return res.status(400).json({ error: 'Shared policy name template is too long (max 80 characters)' });
            await setSetting('policy_name_template_shared', tpl); // '' = default "{service}"
        }
        if (body.proxyDefaultDomain !== undefined) {
            const d = String(body.proxyDefaultDomain || '').trim().toLowerCase();
            if (d.length > 200) return res.status(400).json({ error: 'Domain is too long' });
            await setSetting('proxy_default_domain', d); // '' = first available
        }
        const after = await readAppConfig();
        const LBL = { appName: 'App name', timeZone: 'Time zone', dateFormat: 'Date format', hour12: 'Clock', showResourceGroups: 'Show resource groups', policyNameTemplate: 'Policy name template', policyNameTemplateShared: 'Shared policy name template', proxyDefaultDomain: 'Default proxy domain' };
        const show = (k, v) => k === 'hour12' ? (v ? '12-hour' : '24-hour')
            : k === 'showResourceGroups' ? (v ? 'on' : 'off')
                : k === 'timeZone' ? (v || 'Browser local') : String(v);
        const changes = Object.keys(LBL)
            .filter(k => String(before[k]) !== String(after[k]))
            .map(k => `${LBL[k]}: ${show(k, before[k])} → ${show(k, after[k])}`);
        audit(await getViewer(req), 'settings.app_config', '', changes.length ? { changes: changes.join(' · ') } : { fields: Object.keys(body).join(', ') });
        res.json(after);
    } catch (err) {
        console.error('Error saving app config:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Manual "Refresh" - drop the NetBird-derived in-memory caches so the next reads re-pull
// fresh from the Management API. Open to any logged-in user (served data stays per-viewer
// filtered; this only busts a read cache, it never writes to NetBird).
// Global search (command palette) - networks, resources, peers + (admin) groups, users,
// policies. Results are permission-filtered to what the viewer may see.
app.get('/api/search', async (req, res) => {
    try {
        const q = String(req.query.q || '').trim().toLowerCase();
        if (!q) return res.json({ results: [] });
        const viewer = await getViewer(req);
        const CAP = 6;
        const has = (...vals) => vals.some(v => String(v == null ? '' : v).toLowerCase().includes(q));
        const results = [];

        // Networks + resources + policies share one cached bundle (one set of API calls).
        const usage = await getUsageData().catch(() => null);
        const networks = (usage && usage.networks) || [];
        const grants = await getAllGrants().catch(() => ({}));
        const visibleNets = networks.filter(n => viewer.isAdmin || canViewNetwork(viewer, n.id, grants));

        let nc = 0;
        for (const net of visibleNets) {
            if (nc >= CAP) break;
            if (has(net.name, net.description)) { nc++; results.push({ type: 'network', id: net.id, title: net.name || net.id, subtitle: net.description || '', to: `/networks/${net.id}` }); }
        }

        // A resource's network = the visible network whose resources[] (ids) includes it.
        let rc = 0;
        for (const r of (usage && usage.resources) || []) {
            if (rc >= CAP) break;
            if (!has(r.name, r.address)) continue;
            const net = visibleNets.find(n => Array.isArray(n.resources) && n.resources.includes(r.id));
            if (!net) continue;
            rc++;
            results.push({ type: 'resource', id: r.id, title: r.name || r.address || r.id, subtitle: [r.address, net.name].filter(Boolean).join(' · '), to: `/networks/${net.id}` });
        }

        // Peers - permission-filtered to the viewer's own when not admin.
        const viewerOid = viewer.isAdmin ? null : (viewer.oid || '__no_match__');
        await ensurePeersFresh().catch(() => { });
        let pc = 0;
        for (const p of await getAllPeers(viewerOid).catch(() => [])) {
            if (pc >= CAP) break;
            if (has(p.name, p.ip, p.dns_label, p.hostname)) { pc++; results.push({ type: 'peer', id: p.id, title: p.name || p.ip || p.id, subtitle: [p.ip, p.os].filter(Boolean).join(' · '), to: `/peers/${p.id}` }); }
        }

        // Reverse-proxy services - for admins and holders of the proxy.manage permission.
        if (viewer.isAdmin || (viewer.perms && viewer.perms['proxy.manage'])) {
            let sc = 0;
            const rp = await getReverseProxyStatus().catch(() => null);
            for (const s of (rp && rp.services) || []) {
                if (sc >= CAP) break;
                if (!has(s.name, s.domain, s.cluster, ...(Array.isArray(s.targetList) ? s.targetList : []))) continue;
                sc++;
                results.push({
                    type: 'proxy', id: s.id, title: s.name || s.domain,
                    subtitle: [s.name && s.name !== s.domain ? s.domain : '', s.cluster].filter(Boolean).join(' · '),
                    to: '/reverse-proxy',
                });
            }
        }

        // Admin-only entities.
        if (viewer.isAdmin) {
            let gc = 0;
            for (const g of await getGroups().catch(() => [])) {
                if (gc >= CAP) break;
                if (has(g.name)) { gc++; results.push({ type: 'group', id: g.id, title: g.name || g.id, subtitle: '', to: `/groups/${encodeURIComponent(g.id)}` }); }
            }
            let uc = 0;
            for (const u of await getAllUsers().catch(() => [])) {
                if (uc >= CAP) break;
                if (has(u.name, u.email)) { uc++; results.push({ type: 'user', id: u.id, title: u.name || u.email || u.id, subtitle: u.email || '', to: `/users/${encodeURIComponent(u.id)}` }); }
            }
            let plc = 0;
            for (const pol of (usage && usage.policies) || []) {
                if (plc >= CAP) break;
                if (has(pol.name)) { plc++; results.push({ type: 'policy', id: pol.id || pol.name, title: pol.name || 'Policy', subtitle: '', to: '/policies' }); }
            }
            let apc = 0;
            for (const ap of await listAccessProfiles().catch(() => [])) {
                if (apc >= CAP) break;
                if (has(ap.name)) { apc++; results.push({ type: 'profile', id: String(ap.id), title: ap.name, subtitle: ap.shared ? 'Shared profile' : 'Direct profile', to: '/operations?tab=profiles' }); }
            }
        }

        res.json({ results });
    } catch (err) {
        console.error('Search error:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.post('/api/refresh', async (req, res) => {
    try {
        resetNbCaches();
        // Re-pull the DB-backed caches NOW (peers + users) so the data is already fresh the
        // moment the UI refetches - don't rely on a lazy re-pull. Live calls (networks, groups,
        // network detail) hit the NetBird API directly, so they're fresh on the next read.
        await Promise.allSettled([ensurePeersFresh(), ensureUsersFresh()]);
        res.json({ status: 'ok' });
    } catch (err) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

// NetBird Management API connection - admin only. The GET never returns the token,
// only whether one is set, so it can't be read back out of the app.
app.get('/api/integrations/netbird', requireAdmin, async (req, res) => {
    try {
        res.json(getNbApiConfig());
    } catch (err) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.put('/api/integrations/netbird', requireAdmin, async (req, res) => {
    try {
        const body = req.body || {};
        let url;
        if (body.url !== undefined) {
            url = String(body.url || '').trim();
            if (url) { try { new URL(url); } catch { return res.status(400).json({ error: 'Invalid API URL' }); } }
        }
        const out = await setNbApiConfig({ url, token: body.token });
        // Never log the token itself - only that the connection settings changed.
        audit(await getViewer(req), 'settings.netbird_api', out.url, { urlChanged: url !== undefined, tokenChanged: !!(body.token && String(body.token).trim()) });
        res.json(out);
    } catch (err) {
        console.error('Error saving NetBird API config:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Incoming-webhook auth - admin only. The endpoint NetBird posts events to, plus the
// Bearer token it must present. The GET never returns the token, only whether one is set.
// The endpoint URL carries the account: main → /api/webhook, a managed tenant → /api/webhook/t/<id>
// (currentTenantAccount() is set by the tenant middleware while managing a tenant). The frontend
// derives the notifications URL from this by swapping the /api/webhook path segment.
async function webhookConfigResponse() {
    const base = (process.env.BASE_URL || '').replace(/\/$/, '');
    const acct = currentTenantAccount() || '';
    const path = `/api/webhook${acct ? `/t/${encodeURIComponent(acct)}` : ''}`;
    return { ...(await getWebhookConfig()), endpoint: base ? base + path : path };
}

app.get('/api/integrations/webhook', requireAdmin, async (req, res) => {
    try {
        res.json(await webhookConfigResponse());
    } catch (err) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.get('/api/integrations/webhook/nb-status', requireAdmin, async (req, res) => {
    try {
        const status = await getNetbirdWebhookStatus();
        const delivery = await getIngestionHealth().then((h) => h.webhook, () => undefined);
        res.json({ ...status, delivery });
    } catch (err) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.put('/api/integrations/webhook/silence-hours', requireAdmin, async (req, res) => {
    try {
        const silenceHours = await setWebhookSilenceHours(req.body && req.body.silenceHours);
        audit(await getViewer(req), 'settings.webhook_silence', '', { silenceHours });
        res.json({ silenceHours });
    } catch (err) {
        res.status(400).json({ error: err.message || 'Failed to save' });
    }
});

app.get('/api/ingestion-health', requireAdmin, async (req, res) => {
    try {
        res.json(await getIngestionHealth());
    } catch (err) {
        console.error('Error building ingestion health:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.put('/api/integrations/webhook', requireAdmin, async (req, res) => {
    try {
        const body = req.body || {};
        await setWebhookConfig({
            token: body.token, clear: body.clear === true,
            notifToken: body.notifToken, clearNotif: body.clearNotif === true,
        });
        // Never log the tokens themselves - only that auth was changed.
        audit(await getViewer(req), 'settings.webhook', '', {
            tokenChanged: !!(body.token && String(body.token).trim()), cleared: body.clear === true,
            notifTokenChanged: !!(body.notifToken && String(body.notifToken).trim()), notifCleared: body.clearNotif === true,
        });
        res.json(await webhookConfigResponse());
    } catch (err) {
        console.error('Error saving webhook config:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// ── Traffic Events API pull (per account; the alternative to webhook event streaming) ──
// GET returns config AND status together - the card shows one thing, so it fetches one thing.
app.get('/api/traffic-pull', requireAdmin, async (req, res) => {
    try {
        res.json(await getTrafficPullStatus());
    } catch (err) {
        console.error('Error loading traffic-pull config:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.put('/api/traffic-pull', requireAdmin, async (req, res) => {
    try {
        const enabled = !!(req.body && req.body.enabled);
        await setTrafficPullConfig({ enabled });
        audit(await getViewer(req), 'settings.traffic_pull', '', { enabled });
        // Enabling kicks ONE immediate sync so data shows up now instead of at the next 5-minute
        // tick. Fire-and-forget, pinned to the account being managed (the response must not wait
        // on a NetBird round-trip that may walk many pages).
        if (enabled) {
            const acct = currentTenantAccount();
            const run = acct ? () => runWithTenant(acct, syncTrafficEvents) : syncTrafficEvents;
            run().catch(e => console.error('[TrafficPull] initial sync error:', e.message));
        }
        res.json(await getTrafficPullStatus());
    } catch (err) {
        console.error('Error saving traffic-pull config:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// ── Audit Events API pull (per account; the alternative to webhook event streaming for admin events) ──
// GET returns config AND status together - the card shows one thing, so it fetches one thing.
app.get('/api/audit-pull', requireAdmin, async (req, res) => {
    try {
        res.json(await getAuditPullStatus());
    } catch (err) {
        console.error('Error loading audit-pull config:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.put('/api/audit-pull', requireAdmin, async (req, res) => {
    try {
        const enabled = !!(req.body && req.body.enabled);
        await setAuditPullConfig({ enabled });
        audit(await getViewer(req), 'settings.audit_pull', '', { enabled });
        // Enabling kicks ONE immediate sync so data shows up now instead of at the next 5-minute
        // tick. Fire-and-forget, pinned to the account being managed (the response must not wait
        // on a NetBird round-trip that may walk many pages).
        if (enabled) {
            const acct = currentTenantAccount();
            const run = acct ? () => runWithTenant(acct, syncAuditEvents) : syncAuditEvents;
            run().catch(e => console.error('[AuditPull] initial sync error:', e.message));
        }
        res.json(await getAuditPullStatus());
    } catch (err) {
        console.error('Error saving audit-pull config:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// One-click: point NetBird's Account Notifications at our receiver for the CURRENT account.
// '/api/integrations/webhook' is tenant-allowlisted, so this runs IN the active account's context -
// it configures the main account or whichever tenant is being managed, using that account's own
// receiver URL. Always rotates the notifications ingest token (a stored token's plaintext can't be
// recovered), then creates or updates the account's single NetBird webhook channel with ALL event
// types. Response documents the rotation via `rotatedToken`.
app.post('/api/integrations/webhook/notifications-auto', requireAdmin, async (req, res) => {
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true).' });
    try {
        const base = (process.env.BASE_URL || '').replace(/\/$/, '');
        if (!base) return res.status(400).json({ error: 'BASE_URL is not set - it is required to build the notifications webhook URL.' });
        const acct = currentTenantAccount() || '';
        const url = base + `/api/integrations/netbird-notifications${acct ? `/t/${encodeURIComponent(acct)}` : ''}`;
        const out = await autoConfigureNbNotifications(url);
        audit(await getViewer(req), 'webhook.nbsetup', acct ? tenantNameOf(acct) : 'main account', { created: out.created, rotatedToken: out.rotatedToken });
        res.json(out);
    } catch (err) {
        console.error('Error auto-configuring NetBird notifications:', err.message);
        res.status(502).json({ error: err.message || 'Failed to configure NetBird notifications' });
    }
});

// One-click: point NetBird's Event Streaming (the Generic HTTP integration) at our activity-events
// receiver for the CURRENT account. Same tenant-allowlisted '/api/integrations/webhook' prefix, so it
// runs IN the active account's context (main or the managed tenant) and uses that account's own
// receiver URL. The events ingest token is rotated UNLESS the main account's token is env-managed
// (WEBHOOK_AUTH_TOKEN), in which case the env token is reused as-is - see autoConfigureNbEventStreaming;
// `rotatedToken` documents which happened. Bubbles NetBird's own error (e.g. a plan without event
// streaming) up as a 502 with the message.
app.post('/api/integrations/webhook/events-auto', requireAdmin, async (req, res) => {
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true).' });
    try {
        const base = (process.env.BASE_URL || '').replace(/\/$/, '');
        if (!base) return res.status(400).json({ error: 'BASE_URL is not set - it is required to build the events webhook URL.' });
        const acct = currentTenantAccount() || '';
        const url = base + `/api/webhook${acct ? `/t/${encodeURIComponent(acct)}` : ''}`;
        const out = await autoConfigureNbEventStreaming(url);
        audit(await getViewer(req), 'webhook.nbstream', acct ? tenantNameOf(acct) : 'main account', { created: out.created, rotatedToken: out.rotatedToken });
        res.json(out);
    } catch (err) {
        console.error('Error auto-configuring NetBird event streaming:', err.message);
        res.status(502).json({ error: err.message || 'Failed to configure NetBird event streaming' });
    }
});

// Telegram notifications - admin only. GET returns the config (bot token never included) plus
// the distinct NetBird activity types seen, for the event-selection checklist.
app.get('/api/integrations/telegram', requireAdmin, async (req, res) => {
    try {
        const eventTypes = await getAdminEventTypes().catch(() => []);
        res.json({ ...getTelegramConfig(), eventTypes });
    } catch (err) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.put('/api/integrations/telegram', requireAdmin, async (req, res) => {
    try {
        const b = req.body || {};
        // account defaults (inside setTelegramConfig) to the acting account: main or the tenant
        // being managed. tenantActivity is honored only for main; a tenant PUT drops it.
        const out = await setTelegramConfig({ enabled: b.enabled, chatId: b.chatId, categories: b.categories, netbirdEvents: b.netbirdEvents, token: b.token, tenantActivity: b.tenantActivity });
        // The callback webhook (Approve/Deny button presses) is a MAIN-account feature - never
        // touch it from a tenant save.
        if (!currentTenantAccount()) {
            if (out.enabled && out.hasToken && process.env.BASE_URL) telegramSetWebhook(process.env.BASE_URL).catch(() => { });
            else if (!out.enabled) telegramDeleteWebhook().catch(() => { });
        }
        audit(await getViewer(req), 'settings.telegram', '', { enabled: !!out.enabled, tokenChanged: !!(b.token && String(b.token).trim()) });
        res.json(out);
    } catch (err) {
        console.error('Error saving Telegram config:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Manually (re)register the Telegram webhook (for the "Register webhook" button in Settings).
app.post('/api/integrations/telegram/webhook', requireAdmin, async (req, res) => {
    try {
        // Operates on MAIN's callback webhook - never runs from a tenant context (the telegram
        // prefix is tenant-allowlisted for the config routes, so guard this sub-route explicitly).
        if (req.headers['x-tenant-account']) return res.status(400).json({ error: 'Telegram webhook registration runs from the main account only' });
        if (!process.env.BASE_URL) return res.status(400).json({ error: 'BASE_URL is not set - it is required for the Telegram webhook.' });
        res.json(await telegramSetWebhook(process.env.BASE_URL));
    } catch (err) {
        res.status(500).json({ error: err.message || 'Failed to register webhook' });
    }
});

// ─── MSP tenants (admin) - the NetBird Cloud MSP portal, mirrored in-app ───
// Availability: /api/integrations/msp answers with an activated MSP object only for an MSP
// parent account - everyone else gets { available: false } and the UI hides the feature.
// Read-only MSP endpoints the tenant switcher needs - open to admins and tenants.support
// holders. Every other /api/msp route (create/update/delete/token/provision) stays admin-only.
app.get('/api/msp/status', requirePerm('tenants.support'), async (req, res) => {
    try {
        res.json({ ...(await getMspStatus()), hasProvisioningToken: !!getMspProvisioningToken() });
    } catch (err) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

// The MSP provisioning token (write-only): a USER token of an MSP admin, used ONLY to
// create each tenant's own service user + token. Empty = clear.
app.put('/api/msp/provisioning-token', requireAdmin, async (req, res) => {
    try {
        const out = await setMspProvisioningToken((req.body || {}).token);
        audit(await getViewer(req), 'settings.msp_provisioning', 'MSP provisioning token', { set: out.hasProvisioningToken });
        res.json(out);
    } catch (err) {
        console.error('Error saving provisioning token:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Provision (or rotate) the tenant's managed service user + token.
app.post('/api/msp/tenants/:id/provision', requireAdmin, async (req, res) => {
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true).' });
    try {
        const out = await provisionTenantServiceUser(req.params.id);
        audit(await getViewer(req), 'tenant.provision', String(req.params.id), { serviceUser: out.serviceUser, expiresAt: out.expiresAt });
        res.json(out);
    } catch (err) {
        console.error('Error provisioning tenant service user:', err.message);
        res.status(502).json({ error: err.message || 'Failed to provision' });
    }
});

app.get('/api/msp/tenants', requirePerm('tenants.support'), async (req, res) => {
    try {
        res.json(await listMspTenants({ strict: true }));
    } catch (err) {
        console.error('Error listing MSP tenants:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// The switchable accounts (the official switcher's own endpoint) - drives the app's
// tenant switcher; its item `id` is what goes into the account switch.
app.get('/api/msp/switcher', requirePerm('tenants.support'), async (req, res) => {
    try {
        res.json(await listMspSwitcher());
    } catch (err) {
        console.error('Error listing MSP switcher:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.post('/api/msp/tenants', requireAdmin, async (req, res) => {
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true).' });
    try {
        const b = req.body || {};
        // Optional "Initial Setup" toggles from the Add Tenant modal (create only). Defaults match
        // today's behavior + notifications: seed/provision/notifications on, events off (Business plan).
        const setup = b.setup || {};
        // createMspTenant provisions the tenant's managed service user + token itself (awaited,
        // best-effort) BEFORE seeding, gated by setup.provision/setup.seed. The seed summary it returns
        // (rules/blocklist/retention/nbSettings copied) extends the audit; out.provisioned reports the
        // provision step (null = skipped, true/false = attempted).
        const out = await createMspTenant({ name: b.name, domain: b.domain, groups: b.groups }, setup);
        // Point NetBird at OUR receivers for the new tenant. Both run AFTER creation (they need the
        // tenant id + BASE_URL) inside runWithTenant so every NetBird call targets the tenant. Each is
        // its own try/catch, best-effort - a webhook failure must never fail creation. They depend on
        // the tenant's own token: if provisioning was skipped/failed they fail, which is reported, not fatal.
        const base = (process.env.BASE_URL || '').replace(/\/$/, '');
        // Account Notifications receiver (checked by default). null = not requested; bool = attempted.
        let notifications = null;
        if (setup.notifications !== false) {
            notifications = false;
            try {
                if (!base) throw new Error('BASE_URL is not set');
                const url = base + `/api/integrations/netbird-notifications/t/${encodeURIComponent(out.id)}`;
                await runWithTenant(out.id, () => autoConfigureNbNotifications(url));
                notifications = true;
            } catch (e) { console.error(`[MSP] auto-notifications -> ${out.id}:`, e.message); }
        }
        // Activity Events / event streaming (UNCHECKED by default - needs a Business plan). Only runs
        // when explicitly requested. null = not requested; bool = attempted.
        let events = null;
        if (setup.events === true) {
            events = false;
            try {
                if (!base) throw new Error('BASE_URL is not set');
                const url = base + `/api/webhook/t/${encodeURIComponent(out.id)}`;
                await runWithTenant(out.id, () => autoConfigureNbEventStreaming(url));
                events = true;
            } catch (e) { console.error(`[MSP] auto-events -> ${out.id}:`, e.message); }
        }
        // Compact setup summary for the response + audit: null = skipped/not requested, bool = attempted
        // result. seeded is null when "Sync Settings From Defaults" was unchecked, else true/false.
        const setupSummary = {
            provisioned: out.provisioned,
            seeded: setup.seed === false ? null : !!out.seeded,
            notifications,
            events,
        };
        audit(await getViewer(req), 'tenant.create', String(b.name || ''), { domain: String(b.domain || ''), ...(out.seeded ? { seeded: out.seeded } : {}), setup: setupSummary });
        res.json({ ...out, setup: setupSummary });
    } catch (err) {
        console.error('Error creating MSP tenant:', err.message);
        res.status(502).json({ error: err.message || 'Failed to create tenant' });
    }
});

app.put('/api/msp/tenants/:id', requireAdmin, async (req, res) => {
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true).' });
    try {
        const b = req.body || {};
        const out = await updateMspTenant(req.params.id, { name: b.name, groups: b.groups });
        audit(await getViewer(req), 'tenant.update', String(b.name || req.params.id), {});
        res.json(out);
    } catch (err) {
        console.error('Error updating MSP tenant:', err.message);
        res.status(502).json({ error: err.message || 'Failed to update tenant' });
    }
});

app.delete('/api/msp/tenants/:id', requireAdmin, async (req, res) => {
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true).' });
    try {
        const out = await deleteMspTenant(req.params.id);
        audit(await getViewer(req), 'tenant.delete', String(req.params.id), { cleaned: out.cleaned });
        res.json(out);
    } catch (err) {
        console.error('Error deleting MSP tenant:', err.message);
        res.status(502).json({ error: err.message || 'Failed to delete tenant' });
    }
});

app.put('/api/msp/tenants/:id/token', requireAdmin, async (req, res) => {
    const token = (req.body || {}).token;
    if (typeof token !== 'string' || (token !== '' && !token.trim())) {
        return res.status(400).json({ error: 'Send token as a string; an empty string clears it.' });
    }
    try {
        const out = await setMspTenantToken(req.params.id, token);
        audit(await getViewer(req), 'tenant.token', String(req.params.id), { set: out.hasApiToken });
        res.json(out);
    } catch (err) {
        console.error('Error saving tenant token:', err.message);
        res.status(err.status || 500).json({ error: err.message || 'Failed to save token' });
    }
});

// Domain ownership check - success activates the tenant; failure returns the TXT challenge.
app.post('/api/msp/tenants/:id/dns', requireAdmin, async (req, res) => {
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true).' });
    try {
        const out = await verifyMspTenantDomain(req.params.id);
        if (out.verified) audit(await getViewer(req), 'tenant.verify', String(req.params.id), {});
        res.json(out);
    } catch (err) {
        console.error('Error verifying MSP tenant domain:', err.message);
        res.status(502).json({ error: err.message || 'Failed to verify domain' });
    }
});

app.get('/api/msp/tenants/:id/overview', requireAdmin, async (req, res) => {
    try {
        res.json(await getMspTenantOverview(req.params.id));
    } catch (err) {
        console.error('Error loading MSP tenant overview:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// ─── Plan tab: the billing plan catalog (main account only, read-only) ───
// The catalog belongs to the MSP's own billing context; /api/msp is a tenant-PLAIN prefix, so an
// X-Tenant-Account is refused here explicitly. Cached ~10 min in db.js.
app.get('/api/msp/billing-plans', requireAdmin, async (req, res) => {
    if (req.headers['x-tenant-account']) return res.status(400).json({ error: 'Billing plans are read from the main account only' });
    try {
        res.json(await getMspBillingPlans());
    } catch (err) {
        console.error('Error loading MSP billing plans:', err.message);
        res.status(502).json({ error: err.message || 'Failed to load billing plans' });
    }
});

// ─── Subscribe ONE tenant to a paid plan (main account only) ───
// THIS CHARGES MONEY: the plan is billed to the MSP account. free/trial tenants get a POST (initial
// MSP subscription), everyone else a PUT - decided in db.js from the tenant's own subscription.
app.post('/api/msp/tenants/:id/subscription', requireAdmin, async (req, res) => {
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true) - subscribing would change billing.' });
    if (req.headers['x-tenant-account']) return res.status(400).json({ error: 'Subscription changes run from the main account only' });
    try {
        const out = await setMspTenantSubscription(req.params.id, (req.body || {}).priceId);
        audit(await getViewer(req), 'tenant.plan', tenantNameOf(req.params.id), {
            plan: out.plan, tier: out.tier, priceId: String((req.body || {}).priceId || ''),
            previousTier: out.previousTier, method: out.method,
        });
        res.json(out.body);
    } catch (err) {
        console.error('Error changing tenant subscription:', err.message);
        res.status(502).json({ error: err.message || 'Failed to change the subscription plan' });
    }
});

// ─── Apply main's default config to ONE tenant (REPLACE semantics) - main account only ───
// Reseeds the tenant's filter rules + noise, blocklist, and retention from main. Refused in tenant
// context (the X-Tenant-Account header) - it must run against main's config as the source.
app.post('/api/msp/tenants/:id/apply-defaults', requireAdmin, async (req, res) => {
    if (req.headers['x-tenant-account']) return res.status(400).json({ error: 'Applying defaults runs from the main account only' });
    try {
        const out = await seedTenantDefaults(req.params.id);
        audit(await getViewer(req), 'tenant.defaults', tenantNameOf(req.params.id), out);
        res.json(out);
    } catch (err) {
        console.error('Error applying tenant defaults:', err.message);
        res.status(500).json({ error: err.message || 'Failed to apply defaults' });
    }
});

// ─── Config drift of ONE tenant vs main (main account only, read-only) ───
// Content-wise comparison (never mutates). /api/msp is a tenant-PLAIN prefix, so this always runs in
// main context and the comparison SQL passes the tenant id explicitly.
app.get('/api/msp/tenants/:id/drift', requireAdmin, async (req, res) => {
    try {
        res.json(await computeTenantDrift(req.params.id));
    } catch (err) {
        console.error('Error computing tenant drift:', err.message);
        res.status(500).json({ error: err.message || 'Failed to compute drift' });
    }
});

app.get('/api/msp/fleet-report', requireAdmin, async (req, res) => {
    if (req.headers['x-tenant-account']) return res.status(400).json({ error: 'The fleet report runs from the main account only' });
    try {
        res.json(await getFleetReport({ strict: true }));
    } catch (err) {
        console.error('Error building fleet report:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// ─── Weekly MSP digest (main account only) - config + immediate Send Now ───
// Disabled by default (production kill switch). /api/msp-digest is a tenant-PLAIN prefix so the
// middleware passes it through to these explicit 400 guards.
app.get('/api/msp-digest', requireAdmin, async (req, res) => {
    if (req.headers['x-tenant-account']) return res.status(400).json({ error: 'The MSP digest is managed from the main account only' });
    try {
        res.json(await getMspDigestConfig());
    } catch (err) {
        res.status(500).json({ error: 'Internal server error' });
    }
});
app.put('/api/msp-digest', requireAdmin, async (req, res) => {
    if (req.headers['x-tenant-account']) return res.status(400).json({ error: 'The MSP digest is managed from the main account only' });
    try {
        const cfg = await setMspDigestConfig(req.body || {});
        audit(await getViewer(req), 'settings.msp-digest', 'MSP Weekly Digest', {
            enabled: cfg.enabled ? `day ${cfg.day} @ ${cfg.hour}:00` : 'off',
            telegram: cfg.telegram ? 'on' : 'off',
            emails: cfg.emails.length,
        });
        res.json(cfg);
    } catch (err) {
        res.status(400).json({ error: err.message || 'Failed to save' });
    }
});
app.post('/api/msp-digest/send', requireAdmin, async (req, res) => {
    if (req.headers['x-tenant-account']) return res.status(400).json({ error: 'The MSP digest is managed from the main account only' });
    try {
        const out = await sendMspDigest({ force: true });
        audit(await getViewer(req), 'msp-digest.send', '', out || {});
        res.json(out || { telegram: false, emails: 0 });
    } catch (err) {
        console.error('Error sending MSP digest:', err.message);
        if (err.code === 'digest_no_recipient') return res.status(502).json({ error: err.message, code: err.code });
        res.status(500).json({ error: 'Internal server error' });
    }
});

// ─── Tenant Defaults profile (main account only) ───
// The EXPLICIT admin-defined reference that seeding/apply/drift read - curated in Settings → Tenant
// Defaults (MSP only), NOT "copy main's live config". An unset profile falls back to deriving main's
// live config. Runs from the main account only; /api/tenant-defaults is a tenant-PLAIN prefix so the
// middleware passes it through here, where an X-Tenant-Account header is refused with 400.
app.get('/api/tenant-defaults', requireAdmin, async (req, res) => {
    if (req.headers['x-tenant-account']) return res.status(400).json({ error: 'Tenant defaults are managed from the main account only' });
    try {
        const profile = await getTenantDefaults();
        const mainCurrent = await deriveDefaultsFromMain(); // powers the "Load Current Main Values" button
        // mfaSupported: the cloud MFA service is not served by every NetBird API base - the UI
        // disables the MFA controls when it is unavailable instead of silently doing nothing.
        res.json({ configured: !!profile, profile: profile || null, mainCurrent, mfaSupported: await mfaSupported() });
    } catch (err) {
        console.error('Error loading tenant defaults:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.put('/api/tenant-defaults', requireAdmin, async (req, res) => {
    if (req.headers['x-tenant-account']) return res.status(400).json({ error: 'Tenant defaults are managed from the main account only' });
    try {
        const saved = await setTenantDefaults(req.body || {});
        const nb = saved.nb || {};
        audit(await getViewer(req), 'settings.tenant-defaults', 'Tenant Defaults', {
            nb: nb.enabled ? 'on' : 'off',
            retentionDays: saved.retentionDays,
            copyFilterRules: saved.copyFilterRules,
            copyBlocklist: saved.copyBlocklist,
        });
        res.json(saved);
    } catch (err) {
        console.error('Error saving tenant defaults:', err.message);
        res.status(400).json({ error: err.message || 'Invalid tenant defaults' });
    }
});

// ─── LIVE NetBird account settings (main OR managed tenant) ───
// Reads/writes the CURRENT account's ACTUAL NetBird settings via the ALS context: main in main mode,
// the managed tenant's own account in tenant mode (/api/netbird-settings is tenant-allowlisted). This
// is the account's REAL settings object - unlike Tenant Defaults, which is a stored template for NEW
// tenants. The infra fields (DNS domain / IP ranges) re-allocate peer IPs and are sent only when the
// live value actually changed (saveNetbirdSettings); MFA availability follows mfaSupported().
app.get('/api/netbird-settings', requireAdmin, async (req, res) => {
    try {
        res.json(await getNetbirdSettings());
    } catch (err) {
        console.error('Error loading NetBird settings:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.put('/api/netbird-settings', requireAdmin, async (req, res) => {
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true).' });
    try {
        const out = await saveNetbirdSettings((req.body || {}).nb || {});
        // audit() tags the tenant id automatically in tenant mode, so the log shows WHICH account changed.
        audit(await getViewer(req), 'settings.netbird_account', 'NetBird Settings', out.summary);
        res.json({ nb: out.nb, mfaSupported: out.mfaSupported });
    } catch (err) {
        console.error('Error saving NetBird settings:', err.message);
        res.status(err.status || 502).json({ error: err.message || 'Failed to save NetBird settings' });
    }
});

// ─── System Health (admin) - scheduler status, DB size, integrations, retention ───
// The root VERSION file is the source of truth (copied to /app/VERSION in Docker;
// one level up when running from backend/ locally). version.txt is a legacy fallback.
const APP_VERSION = (() => {
    for (const p of [path.join(__dirname, 'VERSION'), path.join(__dirname, '..', 'VERSION'), path.join(__dirname, 'version.txt')]) {
        try { const v = fs.readFileSync(p, 'utf8').trim(); if (v) return v; } catch { /* try next */ }
    }
    return '';
})();
app.get('/api/system-health', requireAdmin, async (req, res) => {
    try {
        const stats = await getSystemStats();
        res.json({
            version: APP_VERSION,
            node: process.version,
            uptimeSec: Math.floor((Date.now() - _bootAt) / 1000),
            authEnabled: AUTH_ENABLED,
            schedulers: _schedHealth,
            leader: _leader.status(),
            integrations: {
                netbird: stats.netbird,
                telegram: { enabled: !!getTelegramConfig().enabled, hasToken: !!getTelegramConfig().hasToken, queue: getTelegramQueueStats() },
                smtp: { enabled: !!getSmtpConfig().enabled },
                remoteAccess: { enabled: !!getRemoteAccessConfig().enabled, activeSessions: getRemoteAccessStatusLite().activeSessions },
            },
            db: stats.db,
            activeGrants: stats.activeGrants,
            pendingRequests: stats.pendingRequests,
            scheduledBypasses: stats.scheduledBypasses,
            bypassedPeers: stats.bypassedPeers,
            retention: stats.retention,
        });
    } catch (err) {
        console.error('Error building system health:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// ─── Security & alerts settings (session limits, escalation, review digest, anomaly alerts) ───
app.get('/api/security-config', requireAdmin, async (req, res) => {
    try {
        res.json(getSecurityConfig());
    } catch (err) {
        res.status(500).json({ error: 'Internal server error' });
    }
});
// Send the weekly review digest RIGHT NOW (skips the schedule; still stamps the daily
// marker so today's scheduled send won't duplicate it). Admin only, audited.
app.post('/api/security-config/send-digest', requireAdmin, async (req, res) => {
    try {
        const out = await sendAccessReviewDigest({ force: true });
        audit(await getViewer(req), 'review.send', '', out || {});
        res.json(out || { telegram: false, emails: 0 });
    } catch (err) {
        console.error('Error sending review digest:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.put('/api/security-config', requireAdmin, async (req, res) => {
    try {
        const out = await setSecurityConfig(req.body || {});
        audit(await getViewer(req), 'settings.security', '', {
            sessions: `${out.sessionIdleHours}h idle / ${out.sessionMaxHours}h user / ${out.adminSessionMaxHours}h admin`,
            escalation: `${out.requestReminderMinutes}m reminder / ${out.requestExpireHours}h expiry`,
            review: out.reviewEnabled ? `day ${out.reviewDay} @ ${out.reviewHour}:00` : 'off',
            anomalies: out.anomalyEnabled ? 'on' : 'off',
            jobAlerts: out.schedAlertsEnabled ? 'on' : 'off',
            cloudStatus: !out.cloudStatusEnabled ? 'off' : out.cloudStatusAlerts ? 'on with alerts' : 'on without alerts',
            overlapAlerts: out.overlapAlerts ? `on, ${out.overlapEmails.length} recipient(s)` : 'off',
            retention: out.retentionDays ? `${out.retentionDays} days` : 'off',
        });
        res.json(out);
    } catch (err) {
        res.status(400).json({ error: err.message || 'Failed to save' });
    }
});

// ─── Automatic EDR bypass by OS (admin) - per account ───
// Devices that can never run the EDR agent (phones, Linux servers) otherwise sit compliance-
// blocked until someone bypasses each one by hand. These rules do it automatically, per OS,
// using the same mechanism and bookkeeping as a manual bypass. Off by default.
// NETBIRD_READONLY does NOT block writing the CONFIG (it is app-side state); the apply step
// itself is a NetBird write and is skipped in read-only mode.
app.get('/api/edr-auto-bypass', requireAdmin, async (req, res) => {
    try {
        res.json(await getEdrAutoBypassConfig());
    } catch (err) {
        console.error('Error loading the automatic EDR bypass config:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.put('/api/edr-auto-bypass', requireAdmin, async (req, res) => {
    try {
        const out = await setEdrAutoBypassConfig(req.body || {});
        const summary = out.rules.length
            ? out.rules.map(r => `${EDR_OS_LABELS[r.os] || r.os}: ${r.durationDays ? `${r.durationDays}d` : 'unlimited'}`).join(', ')
            : 'no rules';
        audit(await getViewer(req), 'settings.edr_auto_bypass', '', {
            state: out.enabled ? 'on' : 'off',
            rules: summary,
        });
        res.json(out);
    } catch (err) {
        res.status(400).json({ error: err.message || 'Failed to save' });
    }
});

// ─── Data Retention (admin) - per-account event-retention window ───
// A tiny, tenant-aware slice of retention that is safe to expose while managing a tenant (the
// rest of security-config stays main-only). Main reads/writes the shared security blob's
// retentionDays (unchanged); a tenant reads/writes its own retention_days:<tenant> setting.
app.get('/api/data-retention', requireAdmin, async (req, res) => {
    try {
        res.json(await getRetentionStatus());
    } catch (err) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.put('/api/data-retention', requireAdmin, async (req, res) => {
    try {
        const days = await setRetentionDays((req.body || {}).days);
        audit(await getViewer(req), 'settings.retention', '', { retention: days ? `${days} days` : 'off' });
        res.json(await getRetentionStatus());
    } catch (err) {
        res.status(400).json({ error: err.message || 'Failed to save' });
    }
});

// ─── Access recertification (admin) - periodic keep/revoke attestation of standing access ───
app.get('/api/recertification', requireAdmin, async (req, res) => {
    try {
        res.json(await getRecertification());
    } catch (err) {
        console.error('Error loading recertification:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});
// Open a round on demand (outside the schedule) - e.g. before an audit.
app.post('/api/recertification/start', requireAdmin, async (req, res) => {
    try {
        const state = await getRecertification();
        if (state.open) return res.status(400).json({ error: 'a review round is already open' });
        const viewer = await getViewer(req);
        res.json(await openRecertRound(viewer.name || viewer.email || 'admin'));
    } catch (err) {
        res.status(400).json({ error: err.message || 'Failed to start review' });
    }
});
// Completed-round history + a single round's full report (who decided what, when).
app.get('/api/recertification/rounds', requireAdmin, async (req, res) => {
    try {
        res.json(await listRecertRounds());
    } catch (err) {
        res.status(500).json({ error: 'Internal server error' });
    }
});
app.get('/api/recertification/rounds/:id', requireAdmin, async (req, res) => {
    try {
        res.json(await getRecertRound(parseInt(req.params.id, 10)));
    } catch (err) {
        res.status(400).json({ error: err.message || 'Failed to load round' });
    }
});

// Cancel the open round (discards its items) so a fresh snapshot can be started.
app.post('/api/recertification/cancel', requireAdmin, async (req, res) => {
    try {
        res.json(await cancelRecertRound(await getViewer(req)));
    } catch (err) {
        res.status(400).json({ error: err.message || 'Failed to cancel' });
    }
});
app.post('/api/recertification/items/:id/:decision', requireAdmin, async (req, res) => {
    try {
        const decision = req.params.decision === 'revoke' ? 'revoke' : req.params.decision === 'keep' ? 'keep' : null;
        if (!decision) return res.status(400).json({ error: 'decision must be keep or revoke' });
        res.json(await decideRecertItem(parseInt(req.params.id, 10), decision, await getViewer(req)));
    } catch (err) {
        res.status(400).json({ error: err.message || 'Failed to decide' });
    }
});

// ─── Settings backup / restore (admin) - config only; secrets never leave the server ───
app.get('/api/settings-export', requireAdmin, async (req, res) => {
    try {
        const data = await exportAppSettings();
        audit(await getViewer(req), 'settings.export', 'app settings', { keys: Object.keys(data.settings).length });
        res.setHeader('Content-Disposition', `attachment; filename="netbird-companion-settings-${new Date().toISOString().slice(0, 10)}.json"`);
        res.json(data);
    } catch (err) {
        console.error('Error exporting settings:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});
app.post('/api/settings-import', express.json({ limit: '10mb' }), requireAdmin, async (req, res) => {
    try {
        res.json(await importAppSettings(req.body || {}, await getViewer(req)));
    } catch (err) {
        res.status(400).json({ error: err.message || 'Failed to import' });
    }
});

// ─── Internal ENVELOPE-ENCRYPTED backup (tier 2) - full config + ALL secrets, encrypted with a
// public key on a schedule; only the admin passphrase can decrypt (the server itself cannot). Main
// account only - every route rejects an X-Tenant-Account header. NOT tenant-allowlisted. ───
const rejectTenant = (req, res) => req.headers['x-tenant-account']
    ? (res.status(400).json({ error: 'Internal backup is managed from the main account only' }), true) : false;

app.get('/api/internal-backup', requireAdmin, async (req, res) => {
    if (rejectTenant(req, res)) return;
    try { res.json(await getInternalBackupStatus()); }
    catch (err) { console.error('Error loading internal backup status:', err.message); res.status(500).json({ error: 'Internal server error' }); }
});

// Set / change / reset the encryption passphrase. Audit records the MODE only - never the passphrase.
app.post('/api/internal-backup/passphrase', requireAdmin, async (req, res) => {
    if (rejectTenant(req, res)) return;
    try {
        const { passphrase, currentPassphrase, reset } = req.body || {};
        const { mode } = await setBackupPassphrase({ passphrase, currentPassphrase, reset: !!reset });
        audit(await getViewer(req), 'backup.passphrase', 'Internal Backup Encryption', { mode });
        res.json({ ok: true, mode });
    } catch (err) { res.status(err.status || 400).json({ error: err.message || 'Failed to set passphrase' }); }
});

app.put('/api/internal-backup/config', requireAdmin, async (req, res) => {
    if (rejectTenant(req, res)) return;
    try {
        const cfg = await setInternalBackupConfig(req.body || {});
        audit(await getViewer(req), 'settings.internal-backup', 'Internal Backup Schedule', cfg);
        res.json(cfg);
    } catch (err) { res.status(400).json({ error: err.message || 'Failed to save' }); }
});

app.post('/api/internal-backup/run', requireAdmin, async (req, res) => {
    if (rejectTenant(req, res)) return;
    try {
        const out = await runInternalBackup();
        audit(await getViewer(req), 'backup.run', out.file, { file: out.file, size: out.size });
        res.json(out);
    } catch (err) { res.status(err.status || 400).json({ error: err.message || 'Backup failed' }); }
});

app.post('/api/internal-backup/restore', requireAdmin, async (req, res) => {
    if (rejectTenant(req, res)) return;
    try {
        const { name, passphrase } = req.body || {};
        const fileBuf = await readBackupFile(name); // validates the name (traversal-proof)
        const result = await restoreInternalBackup(fileBuf, passphrase);
        audit(await getViewer(req), 'backup.restore', backupFilePath(name).split(/[\\/]/).pop(), { settings: result.settings, tables: result.tables, skipped: result.skipped });
        res.json(result);
    } catch (err) {
        if (err.code === 'ENOENT') return res.status(404).json({ error: 'Backup file not found' });
        res.status(err.status || 400).json({ error: err.message || 'Restore failed' });
    }
});

// Uploaded restore: raw encrypted bytes in the body (route-local parser), passphrase in a header
// (the raw body can't carry JSON fields). Path is exempt from the global json wrapper (see above).
app.post('/api/internal-backup/upload', requireAdmin, express.raw({ type: 'application/octet-stream', limit: '20mb' }), async (req, res) => {
    if (rejectTenant(req, res)) return;
    try {
        const passphrase = String(req.headers['x-backup-passphrase'] || '');
        // express.raw yields a Buffer only for an application/octet-stream body. Anything else is
        // refused as-is (no conversion) before the file is read or anything changes.
        const fileBuf = req.body;
        if (typeof fileBuf !== 'object' || !Buffer.isBuffer(fileBuf) || !fileBuf.length) return res.status(400).json({ error: 'No file uploaded' });
        const result = await restoreInternalBackup(fileBuf, passphrase);
        audit(await getViewer(req), 'backup.restore', 'uploaded file', { settings: result.settings, tables: result.tables, skipped: result.skipped, source: 'upload' });
        res.json(result);
    } catch (err) { res.status(err.status || 400).json({ error: err.message || 'Restore failed' }); }
});

app.get('/api/internal-backup/download/:name', requireAdmin, async (req, res) => {
    if (rejectTenant(req, res)) return;
    try {
        const filePath = backupFilePath(req.params.name); // validates the name (traversal-proof)
        const name = filePath.split(/[\\/]/).pop();
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
        fs.createReadStream(filePath).on('error', () => { if (!res.headersSent) res.status(404).json({ error: 'Backup file not found' }); }).pipe(res);
    } catch (err) { res.status(400).json({ error: err.message || 'Invalid file name' }); }
});

// ─── Feature permissions - grant specific capabilities to non-admin users/groups ───
app.get('/api/feature-permissions', requireAdmin, async (req, res) => {
    try {
        res.json(getFeaturePermsConfig());
    } catch (err) {
        res.status(500).json({ error: 'Internal server error' });
    }
});
app.put('/api/feature-permissions', requireAdmin, async (req, res) => {
    try {
        const out = await setFeaturePermsConfig(req.body || {});
        audit(await getViewer(req), 'settings.permissions', '', {
            grants: Object.entries(out).map(([k, v]) => `${k}: ${v.users.length}u/${v.groupIds.length}g`).join(', '),
        });
        res.json(out);
    } catch (err) {
        console.error('Error saving feature permissions:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// ─── Approvals config - who may approve access requests (Entra groups + Telegram) ───
app.get('/api/approver-config', requireAdmin, async (req, res) => {
    try {
        res.json({ ...getApproverConfig(), webhookConfigured: !!getTelegramConfig().webhookConfigured });
    } catch (err) {
        res.status(500).json({ error: 'Internal server error' });
    }
});
app.put('/api/approver-config', requireAdmin, async (req, res) => {
    try {
        const b = req.body || {};
        const out = await setApproverConfig({ groupIds: b.groupIds, telegramChatId: b.telegramChatId, telegramApprovers: b.telegramApprovers, delegates: b.delegates });
        // Make sure the callback webhook is registered so Telegram approvals work.
        if (getTelegramConfig().enabled && getTelegramConfig().hasToken && process.env.BASE_URL) telegramSetWebhook(process.env.BASE_URL).catch(() => { });
        audit(await getViewer(req), 'settings.approvers', '', { groups: out.groupIds.length, tgApprovers: out.telegramApprovers.length, delegates: out.delegates.length });
        res.json({ ...out, webhookConfigured: !!getTelegramConfig().webhookConfigured });
    } catch (err) {
        console.error('Error saving approver config:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// ─── Auto-approval config - which requests skip human review (trusted groups + per-target rules) ───
app.get('/api/auto-approval-config', requireAdmin, async (req, res) => {
    try {
        res.json(getAutoApprovalConfig());
    } catch (err) {
        res.status(500).json({ error: 'Internal server error' });
    }
});
app.put('/api/auto-approval-config', requireAdmin, async (req, res) => {
    try {
        const b = req.body || {};
        const out = await setAutoApprovalConfig({ trusted: b.trusted, rules: b.rules });
        audit(await getViewer(req), 'settings.auto_approval', '', { trustedEntries: out.trusted.length, rules: out.rules.length });
        res.json(out);
    } catch (err) {
        console.error('Error saving auto-approval config:', err.message);
        res.status(err.status || 500).json({ error: err.status ? err.message : 'Internal server error', code: err.status && err.code });
    }
});

// Send a test message with the currently-saved config (the UI saves first, then tests).
app.post('/api/integrations/telegram/test', requireAdmin, async (req, res) => {
    try {
        res.json(await telegramTest());
    } catch (err) {
        console.error('Telegram test error:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Auto-create a forum topic per category and store the thread ids. Body: { categories: { key: name } }.
app.post('/api/integrations/telegram/create-topics', requireAdmin, async (req, res) => {
    try {
        const out = await telegramCreateTopics((req.body && req.body.categories) || {});
        audit(await getViewer(req), 'settings.telegram', '', { topicsCreated: out.created || 0 });
        res.json(out);
    } catch (err) {
        console.error('Telegram create-topics error:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.get('/api/integrations/smtp', requireAdmin, async (req, res) => {
    try {
        res.json(getSmtpConfig());
    } catch (err) {
        res.status(500).json({ error: 'Internal server error' });
    }
});
app.put('/api/integrations/smtp', requireAdmin, async (req, res) => {
    try {
        const b = req.body || {};
        const out = await setSmtpConfig({ enabled: b.enabled, host: b.host, port: b.port, secure: b.secure, user: b.user, from: b.from, pass: b.pass });
        audit(await getViewer(req), 'settings.smtp', '', { enabled: !!out.enabled, host: out.host || undefined, passwordChanged: !!(b.pass && String(b.pass).trim()) });
        res.json(out);
    } catch (err) {
        console.error('Error saving SMTP config:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});
const emailNotificationsView = async () => ({ ...(await getEmailNotifications()), netbirdCloud: usesNetbirdCloud(getNbApiConfig().url) });
app.get('/api/email-notifications', requireAdmin, async (req, res) => {
    try {
        res.json(await emailNotificationsView());
    } catch (err) {
        res.status(500).json({ error: 'Internal server error' });
    }
});
app.put('/api/email-notifications', requireAdmin, async (req, res) => {
    const { patch, error } = emailNotificationsPatch(req.body);
    if (error) return res.status(400).json({ error });
    try {
        await saveEmailNotifications(patch);
        const changed = {};
        for (const [key, value] of Object.entries(patch)) changed[key] = Array.isArray(value) ? `${value.length} recipient(s)` : (value ? 'on' : 'off');
        audit(await getViewer(req), 'settings.email-notifications', 'Email Notifications', changed);
        res.json(await emailNotificationsView());
    } catch (err) {
        console.error('Error saving email notifications:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});
// Send a test email to a chosen address (defaults to the current admin's own email).
app.post('/api/integrations/smtp/test', requireAdmin, async (req, res) => {
    try {
        const viewer = await getViewer(req);
        const to = (req.body && String(req.body.to || '').trim()) || (viewer && viewer.email) || '';
        res.json(await smtpTest(to));
    } catch (err) {
        console.error('SMTP test error:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// ─── Access requests (self-service request → admin approval, in-app or via Telegram) ───

app.get('/api/request-targets', async (req, res) => {
    try {
        res.json(await searchRequestTargets(req.query.q || '', { forRequest: req.query.for === 'request' }));
    } catch (e) {
        console.error('Error searching request targets:', e.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

const { refreshAutoApprovalInventory, requestTargetLimit, getRequestLimits, setRequestLimits } = require('./db');
const { fetchUserGroupsFresh } = require('./db');
const { WebSocketServer } = require('ws');
const {
    getRemoteAccessConfig, setRemoteAccessConfig, setRemoteAccessDeps, remoteAccessAvailable, reconcileRemoteAccess,
    createGatewaySetupKey, getRemoteAccessStatus, checkAccess: checkRemoteAccess, createSession: createRemoteSession,
    renewLease: renewRemoteLease, endSession: endRemoteSession, takeToken: takeRemoteToken, attachTunnel: attachRemoteTunnel,
    recheckSessions: recheckRemoteSessions, sweepSessions: sweepRemoteSessions, closeOrphanSessions: closeRemoteOrphans,
    shutdownSessions: shutdownRemoteSessions,
    getRemoteAccessStatusLite, RECHECK_INTERVAL_MS: REMOTE_RECHECK_INTERVAL_MS, WS_MAX_PAYLOAD: REMOTE_WS_MAX_PAYLOAD,
    followSharedSettling: followRemoteTargetSettling, beginStartupSettling: beginRemoteTargetSettling,
} = require('./lib/remote-access');
app.post('/api/access-requests', async (req, res) => {
    try {
        const viewer = await getViewer(req);
        // Auto-approval decides synchronously - load what blocked targets cover right before it.
        if ((req.body || {}).kind !== 'bypass') await refreshAutoApprovalInventory().catch(() => { });
        res.json(await createAccessRequest(req.body || {}, viewer));
    } catch (e) {
        console.error('Error creating access request:', e.message);
        res.status(400).json({ error: e.message || 'Failed to create request', code: e.code });
    }
});

app.get('/api/access-requests/limit', async (req, res) => {
    try {
        res.json(await requestTargetLimit({ type: req.query.type, id: req.query.id }));
    } catch (e) {
        res.status(400).json({ error: e.message || 'Failed to check the target' });
    }
});
app.get('/api/request-limits', requireAdmin, async (req, res) => {
    try {
        res.json(await getRequestLimits());
    } catch (e) {
        console.error('Error reading request limits:', e.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});
app.put('/api/request-limits', requireAdmin, async (req, res) => {
    try {
        const limits = await setRequestLimits(req.body);
        audit(await getViewer(req), 'settings.request_limits', '', { networks: limits.networks, ranges: limits.ranges, profiles: limits.profiles, blocked: limits.blocked.map(t => t.name || t.id).join(', ') });
        res.json(limits);
    } catch (e) {
        console.error('Error saving request limits:', e.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});
// A user's own requests (any logged-in user).
app.get('/api/access-requests/mine', async (req, res) => {
    try {
        const v = await getViewer(req);
        res.json(await listAccessRequests({ requesterId: v.user_id || v.oid || '__none__' }));
    } catch (e) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Cancel one's own pending request (or admin).
app.post('/api/access-requests/:id/cancel', async (req, res) => {
    try {
        res.json(await cancelAccessRequest(parseInt(req.params.id, 10), await getViewer(req)));
    } catch (e) {
        res.status(400).json({ error: e.message || 'Failed to cancel request' });
    }
});

// Approvers (admins + Entra approver group): list requests + pending count for the nav badge.
app.get('/api/access-requests', requireApprover, async (req, res) => {
    try {
        res.json(await listAccessRequests({ status: req.query.status || undefined }));
    } catch (e) {
        res.status(500).json({ error: 'Internal server error' });
    }
});
app.get('/api/access-requests/pending-count', requireApprover, async (req, res) => {
    try {
        res.json({ count: await countPendingRequests() });
    } catch (e) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Approvers: approve (creates the temporary-access grant) / deny.
app.post('/api/access-requests/:id/approve', requireApprover, async (req, res) => {
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true) - approving would grant NetBird access.' });
    try {
        const b = req.body || {};
        res.json(await approveAccessRequest(parseInt(req.params.id, 10), { durationMinutes: b.durationMinutes, expiresAt: b.expiresAt, targets: b.targets, actor: await getViewer(req) }));
    } catch (e) {
        console.error('Error approving access request:', e.message);
        res.status(400).json({ error: e.message || 'Failed to approve request' });
    }
});
app.post('/api/access-requests/:id/deny', requireApprover, async (req, res) => {
    try {
        res.json(await denyAccessRequest(parseInt(req.params.id, 10), { reason: (req.body && req.body.reason) || '', actor: await getViewer(req) }));
    } catch (e) {
        res.status(400).json({ error: e.message || 'Failed to deny request' });
    }
});

// ─── Access Profiles (a named source-groups + protocol/ports bundle = group + policy) ───
// Listing is for network editors (to assign a profile to a resource) and Manage Temporary Access
// holders (shared profiles are grant targets); managing is admin.
app.get('/api/access-profiles', requireNetworkEditor('temp.manage'), async (req, res) => {
    try {
        res.json(await listAccessProfiles());
    } catch (err) {
        console.error('Error listing access profiles:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.post('/api/access-profiles', requireAdmin, async (req, res) => {
    try {
        const { name, sources, protocol, ports, shared, postureChecks } = req.body || {};
        if (!name || !String(name).trim()) return res.status(400).json({ error: 'name is required' });
        const out = await createAccessProfile({ name: String(name).trim(), shared: shared !== false, sources, protocol, ports, postureChecks });
        audit(await getViewer(req), 'profile.create', String(name).trim(), { type: shared !== false ? 'shared' : 'direct', protocol });
        res.json(out);
    } catch (err) {
        console.error('Error creating access profile:', err.message);
        res.status(502).json({ error: err.message || 'Failed to create profile' });
    }
});

app.put('/api/access-profiles/:id', requireAdmin, async (req, res) => {
    try {
        const { name, sources, protocol, ports, postureChecks } = req.body || {};
        if (!name || !String(name).trim()) return res.status(400).json({ error: 'name is required' });
        await updateAccessProfile(parseInt(req.params.id, 10), { name: String(name).trim(), sources, protocol, ports, postureChecks });
        audit(await getViewer(req), 'profile.update', String(name).trim());
        res.json({ status: 'ok' });
    } catch (err) {
        console.error('Error updating access profile:', err.message);
        res.status(502).json({ error: err.message || 'Failed to update profile' });
    }
});

// Where each profile is used: { [id]: { reasons: [{ kind, label }] } }.
app.get('/api/access-profiles/usage', requireAdmin, async (req, res) => {
    try {
        res.json(await getAccessProfileUsage());
    } catch (err) {
        console.error('Error reading access profile usage:', err.message);
        res.status(err.status || 500).json({ error: "Couldn't read where the profiles are used. Try again." });
    }
});

app.delete('/api/access-profiles/:id', requireAdmin, async (req, res) => {
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true).' });
    try {
        const out = await deleteAccessProfile(parseInt(req.params.id, 10));
        if (!out) return res.status(404).json({ error: 'This profile no longer exists.', code: 'PROFILE_NOT_FOUND' });
        audit(await getViewer(req), 'profile.delete', out.name, out.leftover.length ? { leftInNetBird: out.leftover.map(l => `${l.kind} ${l.name}`).join(', ') } : undefined);
        res.json({ status: 'ok', leftover: out.leftover });
    } catch (err) {
        console.error('Error deleting access profile:', err.message);
        res.status(err.status || 502).json({ error: err.status ? err.message : 'Failed to delete profile', code: err.status && err.code, reasons: err.reasons });
    }
});

// Per-network default Access Profiles (admin) - pre-selected when adding a resource.
app.get('/api/network-default-profiles', requireAdmin, async (req, res) => {
    try {
        res.json(await getAllNetworkDefaultProfiles());
    } catch (err) {
        console.error('Error listing network default profiles:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.put('/api/networks/:id/default-profiles', requireAdmin, async (req, res) => {
    try {
        const ids = Array.isArray(req.body?.profileIds) ? req.body.profileIds : [];
        const saved = await setNetworkDefaultProfiles(req.params.id, ids);
        // Record the profile NAMES (not just a count) so the audit + notification are meaningful.
        let meta = { count: saved.length };
        try {
            const byId = new Map((await listAccessProfiles()).map(p => [p.id, p.name]));
            const names = saved.map(id => byId.get(id) || id).filter(Boolean).join(', ');
            meta = names ? { profiles: names } : { profiles: 'none (cleared)' };
        } catch { /* fall back to count */ }
        audit(await getViewer(req), 'network.default_profiles', req.params.id, meta);
        res.json({ status: 'ok', profileIds: saved });
    } catch (err) {
        console.error('Error saving network default profiles:', err.message);
        res.status(err.status || 500).json({ error: err.status ? err.message : 'Internal server error', code: err.status && err.code });
    }
});

// ─── Posture Checks (proxied to NetBird) - list for network editors, manage for admins ───
app.get('/api/posture-checks', requireNetworkEditor(), async (req, res) => {
    try {
        res.json(await listPostureChecks());
    } catch (err) {
        console.error('Error listing posture checks:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Certificate check helper: parse pasted CA certificates and return each one's subject, validity,
// CA flag and SHA-256 fingerprint. Pure parsing (no NetBird call, nothing stored), so it is open to
// every signed-in user - the policy editor shows the fingerprints to non-admin network editors too -
// and works in read-only mode. Inputs are capped (20 entries, 16k characters each).
app.post('/api/posture-checks/inspect-certificates', (req, res) => {
    const pems = req.body && req.body.pems;
    if (!Array.isArray(pems) || pems.length > 20 || pems.some(p => typeof p !== 'string')) {
        return res.status(400).json({ error: 'Send up to 20 PEM certificates as { pems: [...] }.' });
    }
    res.json(require('./lib/pure').inspectCaCertificates(pems));
});

app.post('/api/posture-checks', requireAdmin, async (req, res) => {
    try {
        const { name } = req.body || {};
        if (!name || !String(name).trim()) return res.status(400).json({ error: 'name is required' });
        const out = await createPostureCheck(req.body);
        audit(await getViewer(req), 'posture.create', String(name).trim());
        res.json(out);
    } catch (err) {
        console.error('Error creating posture check:', err.message);
        res.status(502).json({ error: err.message || 'Failed to create posture check' });
    }
});

app.put('/api/posture-checks/:id', requireAdmin, async (req, res) => {
    try {
        const { name } = req.body || {};
        if (!name || !String(name).trim()) return res.status(400).json({ error: 'name is required' });
        const out = await updatePostureCheck(req.params.id, req.body);
        audit(await getViewer(req), 'posture.update', String(name).trim());
        res.json(out);
    } catch (err) {
        console.error('Error updating posture check:', err.message);
        res.status(502).json({ error: err.message || 'Failed to update posture check' });
    }
});

app.delete('/api/posture-checks/:id', requireAdmin, async (req, res) => {
    try {
        const label = await labelBeforeDelete('posture', req.params.id);
        await deletePostureCheck(req.params.id);
        audit(await getViewer(req), 'posture.delete', label);
        res.json({ status: 'ok' });
    } catch (err) {
        console.error('Error deleting posture check:', err.message);
        res.status(502).json({ error: err.message || 'Failed to delete posture check' });
    }
});

const manageDns = requirePerm('networks.manage');

function dnsRoute(work) {
    return async (req, res) => {
        try {
            res.json(await work(req));
        } catch (err) {
            if (!err.status) console.error('DNS request failed:', err.message);
            res.status(err.status || 500).json({ error: err.status ? err.message : 'Internal server error', ...(err.code ? { code: err.code } : {}) });
        }
    };
}

function dnsBody(req) {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        const e = new Error('Send the DNS object as JSON.'); e.status = 400; throw e;
    }
    return body;
}

function dnsWrite(action, label, work) {
    return dnsRoute(async (req) => {
        const target = await label(req);
        const out = await work(req);
        audit(await getViewer(req), action, target);
        return out === undefined || out === null ? { status: 'ok' } : out;
    });
}

const nsName = (req) => String(dnsBody(req).name || '').trim();
const zoneName = (req) => String(dnsBody(req).domain || dnsBody(req).name || '').trim();
const recordName = (req) => { const b = dnsBody(req); return `${b.name || ''} ${b.type || ''}`.trim(); };
const groupCount = (n) => `${n} group${n === 1 ? '' : 's'}`;

app.get('/api/dns/nameservers', manageDns, dnsRoute(() => dns.listNameservers()));
app.post('/api/dns/nameservers', manageDns, dnsWrite('dns.nameserver.create', nsName, (req) => dns.createNameserver(dnsBody(req))));
app.put('/api/dns/nameservers/:id', manageDns, dnsWrite('dns.nameserver.update', nsName, (req) => dns.updateNameserver(req.params.id, dnsBody(req))));
app.delete('/api/dns/nameservers/:id', manageDns, dnsWrite('dns.nameserver.delete', (req) => dns.nameserverLabel(req.params.id), (req) => dns.deleteNameserver(req.params.id)));

app.get('/api/dns/zones', manageDns, dnsRoute(() => dns.listZones()));
app.post('/api/dns/zones', manageDns, dnsWrite('dns.zone.create', zoneName, (req) => dns.createZone(dnsBody(req))));
app.put('/api/dns/zones/:id', manageDns, dnsWrite('dns.zone.update', zoneName, (req) => dns.updateZone(req.params.id, dnsBody(req))));
app.delete('/api/dns/zones/:id', manageDns, dnsWrite('dns.zone.delete', (req) => dns.zoneLabel(req.params.id), (req) => dns.deleteZone(req.params.id)));
app.post('/api/dns/zones/:id/records', manageDns, dnsWrite('dns.record.create', recordName, (req) => dns.createRecord(req.params.id, dnsBody(req))));
app.put('/api/dns/zones/:id/records/:rid', manageDns, dnsWrite('dns.record.update', recordName, (req) => dns.updateRecord(req.params.id, req.params.rid, dnsBody(req))));
app.delete('/api/dns/zones/:id/records/:rid', manageDns, dnsWrite('dns.record.delete', (req) => dns.recordLabel(req.params.id, req.params.rid), (req) => dns.deleteRecord(req.params.id, req.params.rid)));

app.get('/api/dns/settings', manageDns, dnsRoute(() => dns.getDnsSettings()));
app.put('/api/dns/settings', manageDns, dnsWrite('dns.settings.update',
    (req) => `DNS management disabled for ${groupCount((dnsBody(req).disabled_management_groups || []).length)}`,
    (req) => dns.updateDnsSettings(dnsBody(req))));

// Geo data for the geo-location posture check editor.
app.get('/api/locations/countries', async (req, res) => {
    try {
        res.json(await getCountries());
    } catch (err) {
        console.error('Error listing countries:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.get('/api/locations/countries/:code/cities', async (req, res) => {
    try {
        res.json(await getCities(req.params.code));
    } catch (err) {
        console.error('Error listing cities:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// ─── Automations: external HTTP source → auto-provisioned resources (admin only) ───
app.get('/api/automations', requireAdmin, async (req, res) => {
    try {
        res.json(await listAutomations());
    } catch (err) {
        console.error('Error listing automations:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.post('/api/automations', requireAdmin, async (req, res) => {
    try {
        const { name, endpointUrl } = req.body || {};
        if (!name || !String(name).trim()) return res.status(400).json({ error: 'name is required' });
        if (!endpointUrl || !String(endpointUrl).trim()) return res.status(400).json({ error: 'endpoint URL is required' });
        const out = await createAutomation(req.body);
        audit(await getViewer(req), 'automation.create', String(name).trim());
        res.json(out);
    } catch (err) {
        console.error('Error creating automation:', err.message);
        res.status(err.status || 500).json({ error: err.message || 'Failed to create automation' });
    }
});

app.put('/api/automations/:id', requireAdmin, async (req, res) => {
    try {
        const { name } = req.body || {};
        if (!name || !String(name).trim()) return res.status(400).json({ error: 'name is required' });
        await updateAutomation(parseInt(req.params.id, 10), req.body);
        audit(await getViewer(req), 'automation.update', String(name).trim());
        res.json({ status: 'ok' });
    } catch (err) {
        console.error('Error updating automation:', err.message);
        res.status(err.status || 500).json({ error: err.message || 'Failed to update automation' });
    }
});

app.get('/api/automations/:id/deletable', requireAdmin, async (req, res) => {
    try {
        res.json(await countDeletableResources(parseInt(req.params.id, 10)));
    } catch (err) {
        console.error('Error counting deletable resources:', err.message);
        res.status(err.status || 502).json({ error: err.message });
    }
});

app.delete('/api/automations/:id/:choice', requireAdmin, async (req, res) => {
    try {
        const id = parseInt(req.params.id, 10);
        const row = await getAutomationRow(id);
        await deleteAutomation(id, req.params.choice);
        audit(await getViewer(req), 'automation.delete', row ? row.name : `#${id}`);
        res.json({ status: 'ok' });
    } catch (err) {
        console.error('Error deleting automation:', err.message);
        res.status(err.status || 500).json({ error: err.status ? err.message : 'Internal server error' });
    }
});

// Manual "Sync now".
app.post('/api/automations/:id/run', requireAdmin, async (req, res) => {
    try {
        if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true) - automations are disabled.' });
        const viewer = await getViewer(req);
        const result = await runAutomation(parseInt(req.params.id, 10), { trigger: 'manual', actor: viewer });
        res.json(result);
    } catch (err) {
        console.error('Error running automation:', err.message);
        res.status(err.status || 500).json({ error: err.message || 'Failed to run automation' });
    }
});

app.post('/api/automations/:id/approve', requireAdmin, async (req, res) => {
    try {
        if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true) - automations are disabled.' });
        const viewer = await getViewer(req);
        res.json(await approveAutomation(parseInt(req.params.id, 10), { planId: (req.body || {}).planId, actor: viewer }));
    } catch (err) {
        console.error('Error approving automation:', err.message);
        res.status(err.status || 500).json({ error: err.message || 'Failed to approve the changes', code: err.code });
    }
});

// Dry run: the full sync decision walk with zero writes - "what would happen right now"
// (create / re-enable / adopt / conflict / blocked / delete / disable per item). Works
// in read-only mode too, since it never writes.
app.post('/api/automations/:id/dry-run', requireAdmin, async (req, res) => {
    try {
        res.json(await dryRunAutomation(parseInt(req.params.id, 10)));
    } catch (err) {
        console.error('Error dry-running automation:', err.message);
        res.status(err.status || 400).json({ error: err.message || 'Failed to dry-run automation' });
    }
});

// Test the connection + field mapping without creating anything (drives the preview).
app.post('/api/automations/:id/test', requireAdmin, async (req, res) => {
    try {
        const id = parseInt(req.params.id, 10);
        const result = await testAutomation({ ...(req.body || {}), id: Number.isFinite(id) ? id : undefined });
        res.json(result);
    } catch (err) {
        console.error('Error testing automation:', err.message);
        res.status(500).json({ error: err.message || 'Failed to test automation' });
    }
});

// Test a not-yet-saved automation (create form).
app.post('/api/automations/test', requireAdmin, async (req, res) => {
    try {
        res.json(await testAutomation(req.body || {}));
    } catch (err) {
        console.error('Error testing automation:', err.message);
        res.status(500).json({ error: err.message || 'Failed to test automation' });
    }
});

app.get('/api/automations/:id/runs', requireAdmin, async (req, res) => {
    try {
        res.json(await getAutomationRuns(parseInt(req.params.id, 10), 20));
    } catch (err) {
        console.error('Error listing automation runs:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Resources this automation manages, with orphan detection (diagnostics).
app.get('/api/automations/:id/managed', requireAdmin, async (req, res) => {
    try {
        res.json(await getAutomationManaged(parseInt(req.params.id, 10)));
    } catch (err) {
        console.error('Error listing managed resources:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Reconcile the ledger - drop entries whose NetBird resource no longer exists.
app.post('/api/automations/:id/repair', requireAdmin, async (req, res) => {
    try {
        const id = parseInt(req.params.id, 10);
        const out = await repairAutomation(id);
        const row = await getAutomationRow(id);
        audit(await getViewer(req), 'automation.repair', row ? row.name : `#${id}`, { removed: out.removed });
        res.json(out);
    } catch (err) {
        console.error('Error repairing automation:', err.message);
        res.status(500).json({ error: err.message || 'Failed to repair' });
    }
});

// Stop managing all resources (clears the ledger; resources stay in NetBird).
app.post('/api/automations/:id/forget', requireAdmin, async (req, res) => {
    try {
        const id = parseInt(req.params.id, 10);
        const out = await forgetAutomation(id);
        const row = await getAutomationRow(id);
        audit(await getViewer(req), 'automation.forget', row ? row.name : `#${id}`, { forgotten: out.forgotten });
        res.json(out);
    } catch (err) {
        console.error('Error forgetting automation state:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Audit log of changes made through this app - admin only.
app.get('/api/audit', requirePerm('audit.view'), async (req, res) => {
    try {
        const { search, from, to, category, sort, dir, page, per_page } = req.query;
        res.json(await getAuditLog({
            search: search || undefined,
            from: from || undefined,
            to: to || undefined,
            category: category || undefined,
            sort: sort || undefined,
            dir: dir || undefined,
            page: parseInt(page, 10) || 1,
            per_page: Math.min(parseInt(per_page, 10) || 20, 200),
        }));
    } catch (err) {
        console.error('Error loading audit log:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Outbound log - every email / Telegram message the app actually sent (Admin → Notifications).
app.get('/api/outbound-log', requirePerm('audit.view'), async (req, res) => {
    try {
        const { search, channel, status, from, to, sort, dir, page, per_page } = req.query;
        res.json(await getOutboundLog({
            search: search || undefined,
            channel: channel || undefined,
            status: status || undefined,
            from: from || undefined,
            to: to || undefined,
            sort: sort || undefined,
            dir: dir || undefined,
            page: parseInt(page, 10) || 1,
            per_page: Math.min(parseInt(per_page, 10) || 25, 200),
        }));
    } catch (err) {
        console.error('Error loading outbound log:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// The full rendered body of one sent message, for the Preview modal. Same permission as the list
// (audit.view). Main-account admin log - NOT tenant-allowlisted (the Notifications tab is dropped
// in tenant mode). Bodies are large, so they are fetched on demand, one row at a time.
app.get('/api/outbound-log/:id/body', requirePerm('audit.view'), async (req, res) => {
    try {
        const row = await getOutboundBody(parseInt(req.params.id, 10) || 0);
        if (!row) return res.status(404).json({ error: 'Not found' });
        res.json(row);
    } catch (err) {
        console.error('Error loading outbound body:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

function trafficPairFilter(query) {
    const { pair_source: pairSource, pair_destination: pairDestination } = query;
    if (pairSource === undefined && pairDestination === undefined) return {};
    const usable = (v) => typeof v === 'string' && v !== '';
    if (!usable(pairSource) || !usable(pairDestination)) return { error: 'Send pair_source and pair_destination together.' };
    return { pair_source: pairSource, pair_destination: pairDestination };
}

app.get('/api/logs', async (req, res) => {
    try {
        const pair = trafficPairFilter(req.query);
        if (pair.error) return res.status(400).json({ error: pair.error });
        ensureUsersFresh().catch(err => console.error('User refresh error:', err.message));
        ensurePeersFresh().catch(err => console.error('Peer refresh error:', err.message));

        const viewer = await getViewer(req);
        const { search, source, destination, type, protocol, from, to, user, exclude_addr, page, per_page, sort, dir, summary_scope } = req.query;
        const result = await queryEvents({
            run: (sql) => withCancelOnClose(res, sql),
            search,
            source,
            destination,
            type,
            protocol,
            from,
            to,
            user,
            sort, dir,
            exclude_addr: exclude_addr || undefined,
            ...pair,
            summary_scope: summary_scope === '1',
            viewer_oid: (viewer.isAdmin || (viewer.perms && viewer.perms['activity.all'])) ? undefined : (viewer.oid || '__no_match__'),
            page: parseInt(page, 10) || 1,
            per_page: Math.min(200, parseInt(per_page, 10) || 10)
        });

        result.users = await resolveUsersForEvents(result.events);

        res.json(result);
    } catch (err) {
        if (err && err.requestClosed) return;
        console.error('Error querying logs:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Distinct users (Activity filter) - admin only; others don't filter by user
app.get('/api/logs/users', async (req, res) => {
    try {
        const viewer = await getViewer(req);
        if (!viewer.isAdmin && !(viewer.perms && viewer.perms['activity.all'])) return res.json([]);
        res.json(await getDistinctUsers());
    } catch (err) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Distinct source names - admin only
app.get('/api/logs/sources', async (req, res) => {
    try {
        const viewer = await getViewer(req);
        if (!viewer.isAdmin && !(viewer.perms && viewer.perms['activity.all'])) return res.json([]);
        res.json(await getDistinctSources());
    } catch (err) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Stats - admin only
app.get('/api/logs/stats', requireAdmin, async (req, res) => {
    try {
        res.json(await getStats());
    } catch (err) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.get('/api/admin-logs', requirePerm('audit.view'), async (req, res) => {
    try {
        const { search, from, to, category, sort, dir, page, per_page } = req.query;
        ensureUsersFresh().catch(err => console.error('User refresh error:', err.message));

        const result = await queryAdminEvents({
            search: search || undefined,
            from: from || undefined,
            to: to || undefined,
            category: category || undefined,
            sort: sort || undefined,
            dir: dir || undefined,
            page: parseInt(page, 10) || 1,
            per_page: Math.min(200, parseInt(per_page, 10) || 10)
        });
        Object.assign(result, await resolveAdminEventInitiators(result.events));
        result.appUserId = await getOwnNetbirdUserId().catch(() => '');
        res.json(result);
    } catch (err) {
        console.error('Error querying admin logs:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.get('/api/logs/summary', async (req, res) => {
    try {
        const pair = trafficPairFilter(req.query);
        if (pair.error) return res.status(400).json({ error: pair.error });
        const viewer = await getViewer(req);
        const { search, source, destination, type, protocol, from, to, user, page, per_page, sort, dir } = req.query;
        const result = await queryTrafficSummary({
            run: (sql) => withCancelOnClose(res, sql),
            search, source, destination, type, protocol,
            sort, dir,
            from: from || undefined,
            to: to || undefined,
            user: user || undefined,
            ...pair,
            viewer_oid: (viewer.isAdmin || (viewer.perms && viewer.perms['activity.all'])) ? undefined : (viewer.oid || '__no_match__'),
            page: parseInt(page, 10) || 1,
            per_page: Math.min(parseInt(per_page, 10) || 25, 200),
        });
        result.users = await resolveUsersForEvents(result.rows.map(r => ({ user_id: r.userId })));
        res.json(result);
    } catch (err) {
        if (err && err.requestClosed) return;
        console.error('Error querying traffic summary:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

const PROXY_LOG_FILTERS = ['search', 'status', 'method', 'user', 'user_id', 'user_empty', 'service_id', 'service_empty', 'location', 'from', 'to'];
const proxyLogFilters = (query) => Object.fromEntries(PROXY_LOG_FILTERS.map(k => [k, query[k]]));

app.get('/api/reverse-proxy-logs', requirePerm('proxy.manage'), async (req, res) => {
    try {
        res.json(await getProxyAccessLogs({ page: req.query.page, per_page: req.query.per_page, ...proxyLogFilters(req.query) }));
    } catch (err) {
        console.error('Error loading reverse-proxy access logs:', err.message);
        res.status(500).json({ error: err.message || 'Failed to load access logs' });
    }
});

app.get('/api/reverse-proxy-logs/summary', requirePerm('proxy.manage'), async (req, res) => {
    try {
        res.json(await getProxyLogsSummary(proxyLogFilters(req.query)));
    } catch (err) {
        console.error('Error loading proxy logs summary:', err.message);
        res.status(500).json({ error: err.message || 'Failed to load summary' });
    }
});

// Per-service totals over the whole stored history (Services tab row statistics).
app.get('/api/reverse-proxy-logs/service-stats', requirePerm('proxy.manage'), async (req, res) => {
    try {
        res.json(await getProxyServiceStats());
    } catch (err) {
        console.error('Error loading proxy service stats:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.get('/api/reverse-proxy-domains', requirePerm('proxy.manage'), async (req, res) => {
    try {
        res.json(await getProxyDomains());
    } catch (err) {
        console.error('Error loading reverse-proxy domains:', err.message);
        if (err.status === 502) return res.status(502).json({ error: err.message });
        res.status(500).json({ error: 'Internal server error' });
    }
});

// The canEditNetwork check the proxy helpers apply to every network they change. Grants are
// read only when a restricted viewer actually touches a network.
function networkEditCheck(viewer) {
    let grants = null;
    return async (networkId) => {
        if (viewer.isAdmin || managesNetworks(viewer)) return true;
        if (!grants) grants = await getAllGrants();
        return canEditNetwork(viewer, String(networkId || ''), grants);
    };
}

function proxyWriteRefusal(res, action, serviceId, err, keptStatuses, fallback) {
    const status = keptStatuses.includes(err.status) ? err.status : 502;
    console.error('[proxy] %s %s failed: status %s: %s', action, serviceId || '-', err.nbStatus || err.status || status, err.message);
    res.status(status).json({ error: err.message || fallback, ...(err.nbStatus ? { nbStatus: err.nbStatus } : {}) });
}

app.post('/api/reverse-proxy-services/create', requirePerm('proxy.manage'), async (req, res) => {
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true).' });
    const body = req.body || {};
    try {
        const viewer = await getViewer(req);
        const out = await createProxyService(body, { canEditNetwork: networkEditCheck(viewer) });
        const targets = Array.isArray(body.targets) && body.targets.length ? body.targets : (body.target ? [body.target] : []);
        const t = targets[0] || {};
        audit(viewer, 'proxy.create', out.domain, {
            cluster: String(body.cluster || ''), targetType: String(t.target_type || t.type || ''), port: t.port, protocol: t.protocol || 'http',
            targets: targets.length,
            protection: out.protection.join(', ') || 'none',
        });
        res.json(out);
    } catch (err) {
        proxyWriteRefusal(res, 'create', String(body.domain || ''), err, [400, 403], 'Failed to create service');
    }
});

app.get('/api/reverse-proxy-target-options', requirePerm('proxy.manage'), async (req, res) => {
    try {
        res.json(await getProxyTargetOptions());
    } catch (err) {
        console.error('Error loading proxy target options:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.get('/api/reverse-proxy-services/:id', requirePerm('proxy.manage'), async (req, res) => {
    try {
        res.json(sanitizeProxyService(await getProxyServiceRaw(req.params.id)));
    } catch (err) {
        console.error('Error loading reverse-proxy service:', err.message);
        res.status(err.status === 404 ? 404 : 502).json({ error: err.message || 'Failed to load service' });
    }
});

app.put('/api/reverse-proxy-services/:id', requirePerm('proxy.manage'), async (req, res) => {
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true).' });
    try {
        const viewer = await getViewer(req);
        const out = await updateProxyService(req.params.id, req.body || {}, { canEditNetwork: networkEditCheck(viewer) });
        audit(viewer, 'proxy.update', String((req.body && req.body.domain) || req.params.id), {
            fields: Object.keys(req.body || {}).filter(k => k !== 'domain').join(', ') || 'nothing',
            ...(out.syncedResources.length ? { linkedResources: out.syncedResources.join(', ') } : {}),
            ...(out.failedResources.length ? { failedResources: out.failedResources.join(', ') } : {}),
        });
        res.json(out);
    } catch (err) {
        proxyWriteRefusal(res, 'update', req.params.id, err, [400, 403, 404, 409], 'Failed to update service');
    }
});

app.delete('/api/reverse-proxy-services/:id', requirePerm('proxy.manage'), async (req, res) => {
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true).' });
    try {
        const viewer = await getViewer(req);
        const out = await deleteProxyService(req.params.id, { canEditNetwork: networkEditCheck(viewer) });
        if (!out.alreadyGone) {
            const meta = {
                ...(out.cleanedResources.length ? { deletedResources: out.cleanedResources.join(', ') } : {}),
                ...(out.failedResources.length ? { failedResources: out.failedResources.join(', ') } : {}),
            };
            audit(viewer, 'proxy.delete', out.domain || req.params.id, Object.keys(meta).length ? meta : undefined);
        }
        res.json(out);
    } catch (err) {
        proxyWriteRefusal(res, 'delete', req.params.id, err, [403], 'Failed to delete service');
    }
});

app.post('/api/reverse-proxy-services/expose-container', requirePerm('proxy.manage'), async (req, res) => {
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true).' });
    try {
        const viewer = await getViewer(req);
        const out = await exposeDockerService(req.body || {}, { canEditNetwork: networkEditCheck(viewer) });
        audit(viewer, 'proxy.expose', String((req.body && req.body.serviceDomain) || ''), {
            container: String((req.body && req.body.containerDomain) || ''),
            network: await netLabel(String((req.body && req.body.networkId) || '')),
            routerAttached: req.body && req.body.routerPeerId ? 'yes' : 'no',
            protection: out.service.protection.join(', ') || 'none',
        });
        res.json(out);
    } catch (err) {
        proxyWriteRefusal(res, 'expose', String((req.body && req.body.serviceDomain) || ''), err, [400, 403], 'Failed to expose container');
    }
});

// Pull new access logs from NetBird RIGHT NOW (the page's refresh button) - same sync the
// scheduler runs every 5 minutes, just on demand. Read-only against NetBird.
app.post('/api/reverse-proxy-logs/sync', requirePerm('proxy.manage'), async (req, res) => {
    try {
        await syncProxyAccessLogs();
        res.json({ status: 'ok' });
    } catch (err) {
        console.error('Error syncing proxy access logs:', err.message);
        res.status(500).json({ error: err.message || 'Failed to sync access logs' });
    }
});

// Distinct users seen in the stored proxy logs (user filter dropdown).
app.get('/api/reverse-proxy-logs/users', requirePerm('proxy.manage'), async (req, res) => {
    try {
        res.json(await getProxyLogUsers());
    } catch (err) {
        console.error('Error loading proxy log users:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Manual refresh: bust the 60s status cache and answer with a fresh pull from the API.
app.post('/api/reverse-proxy-status/refresh', requirePerm('proxy.manage'), async (req, res) => {
    try {
        bustReverseProxyCache();
        res.json(await getReverseProxyStatus());
    } catch (err) {
        console.error('Error refreshing reverse-proxy status:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.get('/api/reverse-proxy-status', requirePerm('proxy.manage'), async (req, res) => {
    try {
        res.json(await getReverseProxyStatus());
    } catch (err) {
        console.error('Error loading reverse-proxy status:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Live NetBird activity events for the tenant currently being managed. Only valid IN tenant
// context (the middleware allows this route there); pulls straight from the tenant's NetBird
// Events-per-hour for the dashboard chart. Admins see all traffic; restricted users only theirs.
app.get('/api/stats/hourly', async (req, res) => {
    try {
        const viewer = await getViewer(req);
        res.json(await getHourlyEventCounts({
            viewerOid: (viewer.isAdmin || (viewer.perms && viewer.perms['activity.all'])) ? undefined : (viewer.oid || '__no_match__'),
            hours: req.query.hours,
        }));
    } catch (err) {
        console.error('Error loading hourly stats:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// IP-assignment history - who held a NetBird IP at a given time (forensic lookup, admin only).
app.get('/api/ip-history', requirePerm('audit.view'), async (req, res) => {
    try {
        const { q, at, user, sort, dir, page, per_page } = req.query;
        res.json(await queryIpHistory({
            q: q || undefined,
            at: at || undefined,
            user: user || undefined,
            sort: sort || undefined,
            dir: dir || undefined,
            page: parseInt(page, 10) || 1,
            per_page: Math.min(parseInt(per_page, 10) || 25, 200),
        }));
    } catch (err) {
        console.error('Error querying IP history:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Distinct users in the IP history (for the page's user filter).
app.get('/api/ip-history/users', requirePerm('audit.view'), async (req, res) => {
    try {
        res.json(await getIpHistoryUsers());
    } catch (err) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.get('/api/admin-logs/stats', requirePerm('audit.view'), async (req, res) => {
    try {
        res.json(await getAdminStats());
    } catch (err) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Full users list (NetBird /api/users cache) - admin only
app.get('/api/users', requirePerm('temp.manage'), async (req, res) => {
    try {
        await ensureUsersFresh();
        res.json(await getAllUsers());
    } catch (err) {
        console.error('Error listing users:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Default Auto-Assigned Groups for invitations (admin only) - the invite modal pre-selects them.
// MUST stay ABOVE /api/users/:id, or the param route swallows the literal path. /api/users* is
// tenant-allowlisted, so each account (main or tenant) reads and writes its OWN defaults.
app.get('/api/users/invite-defaults', requireAdmin, async (req, res) => {
    try {
        res.json({ groups: await getInviteDefaultGroups() });
    } catch (err) {
        console.error('Error loading invite defaults:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.put('/api/users/invite-defaults', requireAdmin, async (req, res) => {
    try {
        const b = req.body || {};
        if (!Array.isArray(b.groups)) return res.status(400).json({ error: 'Groups must be a list' });
        const groups = await setInviteDefaultGroups(b.groups);
        audit(await getViewer(req), 'settings.invite_defaults', '', { groups: groups.length });
        res.json({ groups });
    } catch (err) {
        console.error('Error saving invite defaults:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Expanded detail for one user (user detail page). Admins can view anyone; a
// regular user may view only their own profile (so each user sees their own data).
app.get('/api/users/:id', async (req, res) => {
    try {
        const viewer = await getViewer(req);
        const isSelf = !!viewer.user_id && req.params.id === viewer.user_id;
        if (!viewer.isAdmin && !isSelf) return res.status(403).json({ error: 'Forbidden' });
        await Promise.all([ensureUsersFresh(), ensurePeersFresh()]);
        const detail = await getUserDetail(req.params.id);
        if (!detail) return res.status(404).json({ error: 'User not found' });
        res.json(detail);
    } catch (err) {
        console.error('Error loading user detail:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Invite a user (admin only). NetBird Cloud creates the user in the "invited" state and
// sends the invitation e-mail itself. Runs in the current account context, so it also works
// while managing an MSP tenant (/api/users* is in TENANT_CTX_PREFIXES).
app.post('/api/users/invite', requireAdmin, async (req, res) => {
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true).' });
    try {
        const b = req.body || {};
        const name = String(b.name || '').trim().slice(0, 100);
        const email = String(b.email || '').trim();
        const role = String(b.role || 'user');
        const autoGroups = Array.isArray(b.autoGroups) ? b.autoGroups.map(g => String(g || '')).filter(Boolean) : [];
        // Validate here (400) so a bad form never reaches NetBird - real API failures stay 502.
        if (!name) return res.status(400).json({ error: 'A name is required' });
        if (!isPlausibleEmail(email)) return res.status(400).json({ error: 'A valid e-mail address is required' });
        if (!USER_ROLES.includes(role)) return res.status(400).json({ error: 'Unknown role' });
        if (b.autoGroups !== undefined && !Array.isArray(b.autoGroups)) return res.status(400).json({ error: 'Auto-assigned groups must be a list' });
        const user = await inviteUser({ name, email, role, autoGroups });
        audit(await getViewer(req), 'user.invite', email, { role, groups: autoGroups.length });
        res.json(user);
    } catch (err) {
        console.error('Error inviting user:', err.message);
        res.status(err.status || 502).json({ error: err.message || 'Failed to invite the user' });
    }
});

// Re-send a pending invitation (admin only) - the dashboard's "Resend" action.
app.post('/api/users/:id/resend-invite', requireAdmin, async (req, res) => {
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true).' });
    try {
        // Resolve the target's name/e-mail from the mirror BEFORE the call, so the audit
        // names the person instead of an opaque NetBird id.
        let label = req.params.id;
        try {
            const u = (await getAllUsers()).find(x => x && x.id === req.params.id);
            if (u) label = u.email || u.name || label;
        } catch { /* keep the id */ }
        const out = await resendUserInvite(req.params.id);
        audit(await getViewer(req), 'user.invite.resend', label);
        res.json(out);
    } catch (err) {
        console.error('Error resending invitation:', err.message);
        res.status(502).json({ error: err.message || 'Failed to resend the invitation' });
    }
});

// Delete a user (admin only) - NetBird also deletes THE USER'S PEERS. deleteUser resolves the
// name/e-mail before the call so the audit names the person, and refuses the account owner and
// the app's own service user (those throw with status 400; real API failures stay 502).
// /api/users* is tenant-allowlisted, so in MSP tenant mode this deletes the TENANT's user.
app.delete('/api/users/:id', requireAdmin, async (req, res) => {
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true).' });
    try {
        const out = await deleteUser(req.params.id);
        audit(await getViewer(req), 'user.delete', out.label);
        res.json(out);
    } catch (err) {
        console.error('Error deleting user:', err.message);
        // The user is gone from NetBird even though the cleanup after it failed - audit the delete.
        if (err.userDeleted) audit(await getViewer(req).catch(() => null), 'user.delete', err.userDeleted.label, { cleanupFailed: true });
        res.status(err.status || 502).json({ error: err.message || 'Failed to delete the user' });
    }
});

// Block / unblock a user (admin only) - the dashboard's user block toggle. setUserBlocked resends
// role + auto_groups so NetBird's PUT doesn't wipe them, and refuses the account owner and the
// app's own service user (those throw with status 400; real API failures stay 502). The identity
// is resolved for the audit. /api/users* is tenant-allowlisted, so this targets the TENANT's user.
app.post('/api/users/:id/block', requireAdmin, async (req, res) => {
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true).' });
    try {
        const blocked = !!(req.body || {}).blocked;
        const out = await setUserBlocked(req.params.id, blocked);
        audit(await getViewer(req), blocked ? 'user.block' : 'user.unblock', out.label);
        res.json(out);
    } catch (err) {
        console.error('Error updating user block state:', err.message);
        res.status(err.status || 502).json({ error: err.message || 'Failed to update the user' });
    }
});

// Reset a user's MFA (admin only). Available only when NetBird serves the cloud MFA service on this
// API base (resetUserMfa probes mfaSupported) - otherwise it throws 501 and the UI disables the
// button with an explanatory tooltip. Real API failures stay 502.
app.post('/api/users/:id/reset-mfa', requireAdmin, async (req, res) => {
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true).' });
    try {
        const out = await resetUserMfa(req.params.id);
        audit(await getViewer(req), 'user.mfa_reset', out.label);
        res.json(out);
    } catch (err) {
        console.error('Error resetting user MFA:', err.message);
        res.status(err.status || 502).json({ error: err.message || 'Failed to reset MFA' });
    }
});

app.get('/api/peers', async (req, res) => {
    try {
        const viewer = await getViewer(req);
        await ensurePeersFresh();
        const troubleshootsAll = String(req.query.own || '') === '1' && !!(viewer.perms || {})['troubleshoot.all'];
        const peers = await getAllPeers(troubleshootsAll ? null : peerListOwner(viewer));
        res.json(peers.map((peer) => ({ ...peer, viewer_owns: viewerOwnsPeer(viewer, peer) })));
    } catch (err) {
        console.error('Error listing peers:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Create a setup key (admin only). Two callers share this route:
//   • "Add Peer → Server" sends only { name } → the official one-off / 24h / single-use key.
//   • The group Setup Keys tab sends the full official field set (type / expiresInDays /
//     usageLimit / ephemeral / autoGroups / allowExtraDnsLabels) so a key auto-assigns the group.
// createSetupKey defaults every omitted field back to the Add-Peer shape, so both stay correct.
// NetBird returns the PLAINTEXT key exactly once; it is handed straight to the modal and is never
// stored or logged (the audit entry keeps the name + shape only). Runs in the current account
// context, so an MSP can create a tenant's key from tenant mode.
app.post('/api/setup-keys', requireAdmin, async (req, res) => {
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true).' });
    try {
        const b = req.body || {};
        const name = String(b.name || '').trim().slice(0, 100);
        // A setup key never enrolls a device into a Browser Remote Access group: only the keys the
        // Browser Remote Access settings create (for the gateways) do.
        await refuseManagedGroupEdit(Array.isArray(b.autoGroups) ? b.autoGroups : []);
        const key = await createSetupKey({
            name,
            type: b.type === 'reusable' ? 'reusable' : 'one-off',
            expiresInDays: b.expiresInDays,
            usageLimit: b.usageLimit,
            ephemeral: !!b.ephemeral,
            autoGroups: Array.isArray(b.autoGroups) ? b.autoGroups : [],
            allowExtraDnsLabels: !!b.allowExtraDnsLabels,
        });
        audit(await getViewer(req), 'peer.setupkey', key.name || name, {
            type: key.type, usage_limit: key.usage_limit, ephemeral: !!key.ephemeral,
            auto_groups: (key.auto_groups || []).length,
        });
        res.json(key);
    } catch (err) {
        console.error('Error creating setup key:', err.message);
        res.status(err.status || 502).json({ error: err.message || 'Failed to create the setup key' });
    }
});

// Delete a peer (admin only).
app.delete('/api/peers/:id', requireAdmin, async (req, res) => {
    try {
        const label = await labelBeforeDelete('peer', req.params.id);
        const out = await deletePeer(req.params.id);
        audit(await getViewer(req), 'peer.delete', label);
        res.json(out);
    } catch (err) {
        console.error('Error deleting peer:', err.message);
        res.status(400).json({ error: err.message || 'Failed to delete peer' });
    }
});

// Bulk-delete several peers at once (admin only).
app.post('/api/peers/bulk-delete', requireAdmin, async (req, res) => {
    try {
        const viewer = await getViewer(req);
        const ids = Array.isArray(req.body && req.body.ids) ? [...new Set(req.body.ids.filter(Boolean))] : [];
        if (!ids.length) return res.status(400).json({ error: 'ids is required' });
        let deleted = 0;
        const failed = [];
        for (const pid of ids) {
            try { await deletePeer(pid); deleted++; }
            catch (e) { failed.push({ id: pid, error: e.message }); }
        }
        audit(viewer, 'peer.bulk_delete', `${deleted} peer(s)`, { deleted, failed: failed.length, ids });
        res.json({ deleted, failed });
    } catch (err) {
        console.error('Error bulk-deleting peers:', err.message);
        res.status(502).json({ error: err.message || 'Failed to delete peers' });
    }
});

app.get('/api/peers/:id', async (req, res) => {
    try {
        const viewer = await getViewer(req);
        await ensurePeersFresh();
        const peer = await getPeerDetail(req.params.id);
        if (!peer) return res.status(404).json({ error: 'Peer not found' });
        const viewerOwns = viewerOwnsPeer(viewer, peer);
        if (!viewer.isAdmin && !(viewer.perms && (viewer.perms['peers.all'] || viewer.perms['networks.manage'])) && !viewerOwns) {
            return res.status(403).json({ error: 'Forbidden' });
        }
        res.json({ ...peer, viewer_owns: viewerOwns });
    } catch (err) {
        console.error('Error loading peer detail:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// ─── Browser remote access (RDP / SSH through the Browser Gateway) - main account only ───
// The portal authorizes every session (lib/remote-access-auth.js): NetBird only sees the gateway
// peer. Needs SSO - without it there is no NetBird identity to check access against.
function remoteAccessViewerOk(v) {
    const cfg = getRemoteAccessConfig();
    return !!(v && v.authEnabled && v.user_id && (cfg.allowAll || v.isAdmin || (v.perms && v.perms['remote.connect'])));
}
// opts.refresh: false for a passive read (the status line): it never refreshes the users and peers.
const remoteUserGate = ({ refresh = true } = {}) => async (req, res, next) => {
    try {
        if (currentTenantAccount()) return res.status(404).json({ error: 'Browser remote access is not available while managing a tenant.' });
        if (!AUTH_ENABLED) return res.status(403).json({ error: 'Browser remote access needs SSO sign-in.', code: 'NO_SSO' });
        if (!remoteAccessAvailable()) return res.status(403).json({ error: 'Browser remote access is turned off.', code: 'DISABLED' });
        const v = await getViewer(req, { refresh });
        if (!remoteAccessViewerOk(v)) return res.status(403).json({ error: "You don't have permission to use browser remote access.", code: 'FORBIDDEN' });
        req.remoteViewer = v;
        next();
    } catch (err) {
        console.error('[remote-access] viewer:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
};
const requireRemoteUser = remoteUserGate();
const refuseBlockedViewer = (req, res) => {
    if (!req.remoteViewer.blocked) return false;
    res.status(403).json({ error: 'Your NetBird account is blocked. Ask an administrator to unblock it.', code: 'USER_BLOCKED' });
    return true;
};
function sendRemoteError(res, e) {
    const status = e.status || 500;
    if (status >= 500 && !e.code) console.error('[remote-access]', e.message);
    res.status(status).json({ error: status >= 500 && !e.code ? 'Internal server error' : e.message, code: e.code });
}

app.get('/api/remote-access/info', async (req, res) => {
    // A launch link is sent only after a fresh "not settling" answer: never from a cache.
    res.set('Cache-Control', 'no-store');
    try {
        const v = await getViewer(req);
        const cfg = getRemoteAccessConfig();
        res.json({
            available: AUTH_ENABLED && remoteAccessAvailable() && !currentTenantAccount(),
            allowed: remoteAccessViewerOk(v),
            ssoRequired: !AUTH_ENABLED,
            // Remote access is getting ready (after a restart or a change): the page waits with a
            // launch link instead of using it up.
            settling: remoteAccessViewerOk(v) && remoteAccessAvailable() ? await remoteAccessLib.isSettling() : false,
            clipboard: cfg.clipboard, idleTimeoutMin: cfg.idleTimeoutMin, maxDurationHours: cfg.maxDurationHours,
            ...(AUTH_ENABLED && !currentTenantAccount() && remoteAccessViewerOk(v) && remoteAccessAvailable() && remoteAccessLib.browserWanted()
                ? { browser: { keepAliveMin: cfg.browser.keepAliveMin, files: cfg.browser.files, transfer: cfg.browser.transfer } } : {}),
        });
    } catch (err) {
        res.status(500).json({ error: 'Internal server error' });
    }
});
app.post('/api/remote-access/check', requireRemoteUser, async (req, res) => {
    try {
        const body = req.body || {};
        res.json(body.protocol === 'web' ? await remoteBrowser.checkWebAccess() : await checkRemoteAccess(req.remoteViewer, body));
    }
    catch (e) { sendRemoteError(res, e); }
});
app.get('/api/remote-access/bookmarks', requireRemoteUser, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try { res.json({ bookmarks: await remoteAccessLib.listBookmarks(req.remoteViewer) }); }
    catch (e) { sendRemoteError(res, e); }
});
// Where "Add As Resource" may add a missing server: the networks open to Remote Access (Settings >
// Remote Access) that this user may edit. Ids and names only. Empty on a read-only instance. The
// add itself is the ordinary POST /api/networks/:id/resources, with all of its checks.
app.get('/api/remote-access/add-networks', requireRemoteUser, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
        const open = new Set((getRemoteAccessConfig().networks || []).map(String));
        if (NETBIRD_READONLY || !open.size) return res.json({ networks: [] });
        const [networks, grants] = await Promise.all([getNetworks(), getAllGrants()]);
        res.json({
            networks: networks
                .filter(n => n && open.has(String(n.id)) && canEditNetwork(req.remoteViewer, n.id, grants))
                .map(n => ({ id: String(n.id), name: n.name || String(n.id) })),
        });
    } catch (e) { sendRemoteError(res, e); }
});
// The service status line on the connect page: { netbird, gateway, namesGateway? }, each 'up',
// 'down' or 'unknown', and nothing else. Asked only on a user action (the page polls nothing).
app.get('/api/remote-access/health', remoteUserGate({ refresh: false }), async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (refuseBlockedViewer(req, res)) return;
    try {
        const [health, browserGateway] = await Promise.all([remoteAccessLib.getServiceHealth(), remoteBrowser.getBrowserHealth()]);
        res.json(browserGateway ? { ...health, browserGateway } : health);
    } catch (e) { sendRemoteError(res, e); }
});
app.post('/api/remote-access/sessions', requireRemoteUser, async (req, res) => {
    const body = req.body || {};
    try {
        res.json(String(body.protocol || '').toLowerCase() === 'web'
            ? await remoteBrowser.createWebSession(req.remoteViewer, body, req.ip)
            : await createRemoteSession(req.remoteViewer, body, req.ip));
    } catch (e) { sendRemoteError(res, e); }
});
app.post('/api/remote-access/sessions/:id/lease', requireRemoteUser, async (req, res) => {
    const id = String(req.params.id);
    try {
        if (!renewRemoteLease(req.remoteViewer, id) && !(await remoteBrowser.renewWebLease(req.remoteViewer, id, String((req.body || {}).attachment || '')))) return res.status(404).json({ error: 'This session has ended.' });
        res.json({ ok: true });
    } catch (e) { sendRemoteError(res, e); }
});
app.delete('/api/remote-access/sessions/:id', requireRemoteUser, async (req, res) => {
    const id = String(req.params.id);
    try {
        if (!endRemoteSession(req.remoteViewer, id) && (await remoteBrowser.endWebSessionByUser(req.remoteViewer, id)) === 'ending') {
            return res.status(202).json({ ok: true, state: 'ending' });
        }
        res.json({ ok: true });
    } catch (e) { sendRemoteError(res, e); }
});
app.get('/api/remote-access/web-sessions', requireRemoteUser, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try { res.json(await remoteBrowser.listWebSessions(req.remoteViewer)); }
    catch (e) { sendRemoteError(res, e); }
});
app.post('/api/remote-access/sessions/:id/resume', requireRemoteUser, async (req, res) => {
    try { res.json(await remoteBrowser.resumeWebSession(req.remoteViewer, String(req.params.id), req.body || {})); }
    catch (e) { sendRemoteError(res, e); }
});
const webFiles = (handler) => async (req, res) => {
    if (refuseBlockedViewer(req, res)) return;
    try { await handler(req, res, await remoteBrowser.ownedWebSession(req.remoteViewer, String(req.params.id))); } catch (e) {
        if (res.headersSent) res.destroy(); else sendRemoteError(res, e);
    }
};
app.get('/api/remote-access/sessions/:id/files', requireRemoteUser, webFiles(browserFiles.listFiles));
app.get('/api/remote-access/sessions/:id/files/:name', requireRemoteUser, webFiles(browserFiles.downloadFile));
app.delete('/api/remote-access/sessions/:id/files/:name', requireRemoteUser, webFiles(browserFiles.deleteFile));
app.post('/api/remote-access/sessions/:id/uploads', requireRemoteUser, webFiles(browserFiles.startUpload));
app.put('/api/remote-access/sessions/:id/uploads/:uploadId', requireRemoteUser, webFiles(browserFiles.uploadChunk));
app.delete('/api/remote-access/sessions/:id/uploads/:uploadId', requireRemoteUser, webFiles(browserFiles.cancelUpload));
// A launch link from another system (POST /api/v1/remote-access/launch), opened in the browser.
// Only the ticket and the screen size come from the browser; the target and credentials don't.
app.post('/api/remote-access/launch/redeem', requireRemoteUser, async (req, res) => {
    try {
        const b = req.body || {};
        res.json(await remoteAccessLib.redeemLaunch(req.remoteViewer, {
            ticket: b.ticket, width: b.width, height: b.height, dpi: b.dpi, rdp: b.rdp, fixedScreen: b.fixedScreen, timezone: b.timezone,
        }, req.ip));
    } catch (e) { sendRemoteError(res, e); }
});

// ─── API keys (Settings → API Keys): admins, main account only ───
app.get('/api/api-keys', requireAdmin, async (req, res) => {
    if (currentTenantAccount()) return res.status(404).json({ error: 'Main account only' });
    try {
        res.json({
            keys: await apiKeysLib.listApiKeys(),
            scopes: Object.entries(apiKeysLib.SCOPES).map(([id, label]) => ({ id, label })),
            trustProxy: !!process.env.TRUST_PROXY,
        });
    } catch (e) {
        console.error('[api-keys] list failed:', e.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});
app.post('/api/api-keys', requireAdmin, async (req, res) => {
    if (currentTenantAccount()) return res.status(404).json({ error: 'Main account only' });
    try { res.status(201).json(await apiKeysLib.createApiKey(req.body || {}, await getViewer(req))); }
    catch (e) {
        if (e.status) return res.status(e.status).json({ error: e.message, code: e.code });
        console.error('[api-keys] create failed:', e.message);
        res.status(500).json({ error: "The key couldn't be created. Try again." });
    }
});
app.post('/api/api-keys/:id/revoke', requireAdmin, async (req, res) => {
    if (currentTenantAccount()) return res.status(404).json({ error: 'Main account only' });
    try { res.json(await apiKeysLib.revokeApiKey(req.params.id, await getViewer(req))); }
    catch (e) {
        if (e.status) return res.status(e.status).json({ error: e.message, code: e.code });
        console.error('[api-keys] revoke failed:', e.message);
        res.status(500).json({ error: "The key couldn't be revoked. Try again." });
    }
});

// Admin: settings, managed NetBird objects, gateway enrollment, status.
app.get('/api/remote-access/config', requireAdmin, (req, res) => {
    if (currentTenantAccount()) return res.status(404).json({ error: 'Main account only' });
    res.json({ ...getRemoteAccessConfig(), ssoEnabled: AUTH_ENABLED, readonly: NETBIRD_READONLY });
});
app.put('/api/remote-access/config', requireAdmin, async (req, res) => {
    if (currentTenantAccount()) return res.status(404).json({ error: 'Main account only' });
    const before = getRemoteAccessConfig();
    const createMeta = ({ enabled, networkId, profileId, groupId, max }) => ({ enabled, networkId, profileId, groupId, max });
    try {
        const out = await setRemoteAccessConfig(req.body || {});
        remoteBrowser.onConfigChanged();
        audit(await getViewer(req), 'settings.remote_access', '', {
            enabled: out.config.enabled, networks: out.config.networks.length, allowAll: out.config.allowAll,
            wasEnabled: before.enabled, sync: out.sync || undefined, createResources: createMeta(out.config.createResources), browser: out.config.browser,
        });
        res.json(out);
    } catch (e) {
        // Refused before anything was saved; the page reads a 502 as saved.
        if (e.status) return res.status(e.status === 502 ? 503 : e.status).json({ error: e.message, code: e.code });
        // The settings are saved even when NetBird could not be updated; the error says what failed.
        // A change that was saved is audited all the same, with the error.
        const after = getRemoteAccessConfig();
        remoteBrowser.onConfigChanged();
        if (JSON.stringify(after) !== JSON.stringify(before)) {
            audit(await getViewer(req), 'settings.remote_access', '', {
                enabled: after.enabled, networks: after.networks.length, allowAll: after.allowAll,
                wasEnabled: before.enabled, netbirdError: String(e.message || e).slice(0, 300), createResources: createMeta(after.createResources), browser: after.browser,
            });
        }
        res.status(502).json({ error: e.message || 'Could not update NetBird', config: after });
    }
});
app.put('/api/remote-access/connections', requireAdmin, async (req, res) => {
    if (currentTenantAccount()) return res.status(404).json({ error: 'Main account only' });
    try {
        const out = await remoteAccessLib.saveConnection(req.body);
        audit(await getViewer(req), 'settings.remote_connection', out.server, out.connections[out.server]);
        res.json(out);
    } catch (e) { sendRemoteError(res, e); }
});
app.delete('/api/remote-access/connections/:server', requireAdmin, async (req, res) => {
    if (currentTenantAccount()) return res.status(404).json({ error: 'Main account only' });
    try {
        const out = await remoteAccessLib.deleteConnection(req.params.server);
        audit(await getViewer(req), 'settings.remote_connection_delete', out.server);
        res.json(out);
    } catch (e) { sendRemoteError(res, e); }
});
app.get('/api/remote-access/status', requireAdmin, async (req, res) => {
    if (currentTenantAccount()) return res.status(404).json({ error: 'Main account only' });
    try {
        const [status, browser] = await Promise.all([getRemoteAccessStatus(), remoteBrowser.getBrowserStatus()]);
        res.json({ ...status, browser });
    } catch (e) { sendRemoteError(res, e); }
});
// Settings > Remote Access > Servers From Launch Links.
app.get('/api/remote-access/created-resources', requireAdmin, async (req, res) => {
    if (currentTenantAccount()) return res.status(404).json({ error: 'Main account only' });
    res.set('Cache-Control', 'no-store');
    try { res.json(await remoteAccessLib.listCreatedResources()); }
    catch (e) { sendRemoteError(res, e); }
});
// The network launch links add servers to: { peers, peerGroups } creates it with those routing
// peers, { networkId } uses an existing network that has no resources.
app.post('/api/remote-access/create-resources/network', requireAdmin, async (req, res) => {
    if (currentTenantAccount()) return res.status(404).json({ error: 'Main account only' });
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true).', code: 'READONLY' });
    try { res.json(await setUpLaunchNetwork(req.body, await getViewer(req))); }
    catch (e) { sendRemoteError(res, e); }
});
app.delete('/api/remote-access/create-resources/network', requireAdmin, async (req, res) => {
    if (currentTenantAccount()) return res.status(404).json({ error: 'Main account only' });
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true).', code: 'READONLY' });
    try { res.json(await releaseLaunchNetwork(await getViewer(req))); }
    catch (e) { sendRemoteError(res, e); }
});
app.post('/api/remote-access/setup-key', requireAdmin, async (req, res) => {
    if (currentTenantAccount()) return res.status(404).json({ error: 'Main account only' });
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true).' });
    try {
        const asked = (req.body || {}).kind;
        const kind = asked === 'names' || asked === 'web' ? asked : 'ip';
        const key = await createGatewaySetupKey(kind);
        audit(await getViewer(req), 'remote_access.setup_key', { ip: 'Browser Gateway', names: 'Browser Gateway Names', web: 'Browser Gateway Web' }[kind], { expiresInDays: 1, usageLimit: 1 });
        res.json({ key: key && key.key, expires: key && key.expires, name: key && key.name });
    } catch (e) {
        res.status(502).json({ error: e.message || 'Could not create the setup key' });
    }
});

// The tunnel itself is a WebSocket upgrade (no Express middleware runs there): it is authorized
// only by the one-time token that POST /api/remote-access/sessions handed to the signed-in user.
const remoteWss = new WebSocketServer({
    noServer: true,
    maxPayload: REMOTE_WS_MAX_PAYLOAD,
    handleProtocols: (protocols) => (protocols.has('guacamole') ? 'guacamole' : false),
});
function handleRemoteUpgrade(req, socket, head) {
    socket.on('error', () => { });
    const reject = (code, text) => {
        socket.write(`HTTP/1.1 ${code} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
        socket.destroy();
    };
    let url;
    try { url = new URL(req.url, 'http://localhost'); } catch { return reject(400, 'Bad Request'); }
    if (url.pathname !== '/api/remote-access/tunnel') return reject(404, 'Not Found');
    // Same-origin browsers only (the Host the request came to, or the configured BASE_URL).
    const allowedHosts = new Set([String(req.headers.host || '').toLowerCase()]);
    try { if (process.env.BASE_URL) allowedHosts.add(new URL(process.env.BASE_URL).host.toLowerCase()); } catch { /* ignore */ }
    let originHost = '';
    try { originHost = new URL(String(req.headers.origin || '')).host.toLowerCase(); } catch { /* none */ }
    if (!originHost || !allowedHosts.has(originHost)) return reject(403, 'Forbidden');
    const token = url.searchParams.get('token');
    const upgrade = (use) => remoteWss.handleUpgrade(req, socket, head, (ws) => { ws.on('error', () => { }); use(ws); });
    const sessionId = takeRemoteToken(token);
    if (sessionId) return upgrade((ws) => attachRemoteTunnel(sessionId, ws));
    remoteBrowser.takeToken(token).then((web) => {
        upgrade((ws) => {
            if (!web) return attachRemoteTunnel('', ws);
            remoteBrowser.attachWebTunnel(web, ws).catch((e) => {
                console.error('[remote-browser] attach failed:', e.message);
                try { ws.close(1011); } catch { }
            });
        });
    }, () => reject(401, 'Unauthorized'));
}

// ─── Connectivity diagnostics (Troubleshoot page) - all read-only ───
async function canDiagnosePeer(viewer, peerId) {
    if (viewer.isAdmin || (viewer.perms && (viewer.perms['peers.all'] || viewer.perms['networks.manage'] || viewer.perms['troubleshoot.all']))) return true;
    const peer = await getPeerDetail(peerId);
    if (!peer) return true; // let the handler 404 with a consistent message
    return viewerOwnsPeer(viewer, peer);
}

// NetBird Cloud status for the dashboard banner and System Health. Public information, so every
// signed-in viewer may read it. Off when the setting is off or the account is not on NetBird Cloud.
const cloudStatus = createCloudStatus();
const cloudStatusApplies = () => getSecurityConfig().cloudStatusEnabled && usesNetbirdCloud(getNbApiConfig().url);
app.get('/api/netbird-cloud-status', async (req, res) => {
    try {
        if (!cloudStatusApplies()) return res.json({ enabled: false });
        res.json({ enabled: true, ...(await cloudStatus.getDisplayStatus()) });
    } catch (err) {
        console.error('Error loading NetBird Cloud status:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Known-issue notices (routing peers down; integration sync problems for admins) -
// shown as a banner on Troubleshoot and in the dashboard's Needs Attention.
app.get('/api/diagnostics/notices', async (req, res) => {
    try {
        const viewer = await getViewer(req);
        res.json({ notices: await getNbNotices({ forAdmin: !!viewer.isAdmin }) });
    } catch (err) {
        console.error('Error loading diagnostics notices:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Admin "Ignore": hides the notice (and older rows of the same issue) for EVERYONE.
app.post('/api/diagnostics/notices/:id/dismiss', requireAdmin, async (req, res) => {
    try {
        const out = await dismissNbNotification(req.params.id);
        audit(await getViewer(req), 'notice.dismiss', String(req.params.id), { hidden: out.dismissed });
        res.json({ ok: true, ...out });
    } catch (err) {
        console.error('Error dismissing notice:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Hosts for the browser-side checks + "which device am I probably on" (request-IP match).
app.get('/api/diagnostics/info', async (req, res) => {
    try {
        const viewer = await getViewer(req);
        const seesAll = viewer.isAdmin || (viewer.perms && (viewer.perms['peers.all'] || viewer.perms['networks.manage'] || viewer.perms['troubleshoot.all']));
        const who = await diagWhoAmI(req.ip, seesAll ? null : (viewer.oid || viewer.user_id || '__none__'));
        res.json({ hosts: diagHosts(), ...who });
    } catch (err) {
        console.error('Error loading diagnostics info:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Server-side health picture of one device.
app.get('/api/diagnostics/device', async (req, res) => {
    try {
        const viewer = await getViewer(req);
        const peerId = String(req.query.peer_id || '');
        if (!peerId) return res.status(400).json({ error: 'peer_id is required' });
        if (!(await canDiagnosePeer(viewer, peerId))) return res.status(403).json({ error: 'Forbidden' });
        const out = await diagnoseDevice(peerId);
        if (!out) return res.status(404).json({ error: 'Peer not found' });
        res.json(out);
    } catch (err) {
        console.error('Error diagnosing device:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Access-path analysis: can this device reach that target, and if not - why.
app.get('/api/diagnostics/target', async (req, res) => {
    try {
        const viewer = await getViewer(req);
        const peerId = String(req.query.peer_id || '');
        const type = String(req.query.type || 'resource');
        const id = String(req.query.id || '');
        if (!peerId || !id) return res.status(400).json({ error: 'peer_id and id are required' });
        if (!(await canDiagnosePeer(viewer, peerId))) return res.status(403).json({ error: 'Forbidden' });
        const out = await diagnoseTarget(peerId, { type, id });
        if (!out) return res.status(404).json({ error: 'Peer not found' });
        res.json(out);
    } catch (err) {
        console.error('Error diagnosing target:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Free-form address check: "is 10.20.0.5:8080 routed through NetBird, and do I have
// access?" The address is validated here and only ever compared/probed against declared
// NetBird resources and routes (diagnoseAddress refuses to probe uncovered hosts).
app.get('/api/diagnostics/address', async (req, res) => {
    try {
        const viewer = await getViewer(req);
        const peerId = String(req.query.peer_id || '');
        const typed = String(req.query.address || '').trim();
        const address = typed.slice(0, 260);
        if (!peerId || !address) return res.status(400).json({ error: 'peer_id and address are required' });
        if (!/^[A-Za-z0-9.:*/_-]+$/.test(address)) return res.status(400).json({ error: 'Invalid address' });
        if (!(await canDiagnosePeer(viewer, peerId))) return res.status(403).json({ error: 'Forbidden' });
        // An address cut to the limit is still diagnosed, but never offered as a resource.
        const out = await diagnoseAddress(peerId, address, { clipped: typed.length > address.length });
        if (!out) return res.status(404).json({ error: 'Peer not found' });
        res.json(out);
    } catch (err) {
        console.error('Error diagnosing address:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// ─── Access Check (Access Management) - read-only ───
// "Does user X have access to resource Y?" and "who has access to Y?", answered from a fresh
// read of NetBird (lib/access-check.js). It exposes other people's access, so it is limited to
// admins and the holders of the access-management permissions. Session only - not in /api/v1.
const accessCheck = require('./lib/access-check');
const { loadAccessCheckSnapshot, loadAccessCheckRouters } = require('./db');
const ACCESS_CHECK_PERMS = ['temp.manage', 'networks.manage', 'troubleshoot.all'];

async function requireAccessChecker(req, res, next) {
    try {
        const viewer = await getViewer(req);
        if (viewer.isAdmin || ACCESS_CHECK_PERMS.some(p => viewer.perms && viewer.perms[p])) return next();
        res.status(403).json({ error: 'Forbidden' });
    } catch (err) {
        console.error('Error checking access-check permission:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
}

const ACCESS_ID_RE = /^[^\s\u0000-\u001f]{1,200}$/;
// Target + query from the query string, or { error } for a 400.
function parseAccessCheckQuery(q) {
    const type = String(q.type || 'resource');
    const id = String(q.id || '');
    const protocol = String(q.protocol || 'any');
    const portRaw = q.port === undefined || q.port === '' ? '' : String(q.port);
    if (type !== 'resource' && type !== 'network') return { error: 'type must be resource or network' };
    if (!ACCESS_ID_RE.test(id)) return { error: 'id is required' };
    if (!['any', 'tcp', 'udp', 'icmp'].includes(protocol)) return { error: 'protocol must be any, tcp, udp or icmp' };
    let port = null;
    if (portRaw) {
        if (protocol !== 'tcp' && protocol !== 'udp') return { error: 'A port needs the TCP or UDP protocol' };
        if (!/^\d{1,5}$/.test(portRaw) || Number(portRaw) < 1 || Number(portRaw) > 65535) return { error: 'port must be a number from 1 to 65535' };
        port = Number(portRaw);
    }
    return { target: { type, id }, query: { protocol, port } };
}

// The snapshot, plus the routers of every network the target can route through. The Browser
// Gateway policies (main account only) are labelled as infrastructure by id.
async function accessCheckSnapshot(target) {
    const snap = await loadAccessCheckSnapshot();
    const managed = currentTenantAccount() ? {} : ((remoteAccessLib.getRemoteAccessConfig() || {}).managed || {});
    snap.managedPolicyIds = [managed.policyId, managed.namesPolicyId, managed.webPolicyId, managed.webRoutingPolicyId].filter(Boolean);
    snap.routers = target ? await loadAccessCheckRouters(accessCheck.networksForTarget(snap, target)) : new Map();
    return snap;
}

function sendAccessCheckError(res, err, what) {
    if (err && err.code === 'NETBIRD_READ_FAILED') return res.status(503).json({ error: `${err.message}. Try again in a moment.` });
    console.error(`Error ${what}:`, err && err.message);
    res.status(500).json({ error: 'Internal server error' });
}

app.get('/api/access-check/options', requireAccessChecker, async (req, res) => {
    try {
        res.json(accessCheck.accessCheckOptions(await accessCheckSnapshot(null)));
    } catch (err) { sendAccessCheckError(res, err, 'loading access-check options'); }
});

app.get('/api/access-check/user', requireAccessChecker, async (req, res) => {
    const p = parseAccessCheckQuery(req.query);
    if (p.error) return res.status(400).json({ error: p.error });
    const userId = String(req.query.user_id || '');
    if (!ACCESS_ID_RE.test(userId)) return res.status(400).json({ error: 'user_id is required' });
    try {
        const out = accessCheck.explainUserAccess(await accessCheckSnapshot(p.target), { userId, target: p.target, query: p.query });
        if (!out) return res.status(404).json({ error: 'The user or the resource no longer exists' });
        res.json(out);
    } catch (err) { sendAccessCheckError(res, err, 'checking user access'); }
});

app.get('/api/access-check/target', requireAccessChecker, async (req, res) => {
    const p = parseAccessCheckQuery(req.query);
    if (p.error) return res.status(400).json({ error: p.error });
    try {
        const out = accessCheck.whoHasAccess(await accessCheckSnapshot(p.target), { target: p.target, query: p.query });
        if (!out) return res.status(404).json({ error: 'The resource no longer exists' });
        res.json(out);
    } catch (err) { sendAccessCheckError(res, err, 'checking who has access'); }
});

// The Windows diagnostics script, for the local checks a browser cannot perform
// (service state, tunnel adapter, firewall, client log, MTU probing). Lives in
// backend/scripts (tracked in git; the Dockerfile copies it to ./scripts in the image,
// which is the same path relative to server.js in both dev and the container).
app.get('/api/diagnostics/script', (req, res) => {
    const path = require('path');
    const fs = require('fs');
    const p = path.join(__dirname, 'scripts', 'Diagnose-NetBird.ps1');
    if (fs.existsSync(p)) return res.download(p, 'Diagnose-NetBird.ps1');
    res.status(404).json({ error: 'Script not available on this deployment' });
});

app.post('/api/peers/:id/revoke-bypass', async (req, res) => {
    try {
        const viewer = await getViewer(req);
        await ensurePeersFresh();
        const peer = await getPeerDetail(req.params.id);
        if (!peer) return res.status(404).json({ error: 'Peer not found' });
        if (!viewer.isAdmin && !viewerOwnsPeer(viewer, peer)) return res.status(403).json({ error: 'Forbidden' });
        const wasAuto = await revokeBypassByHuman(req.params.id);
        audit(viewer, 'peer.bypass_revoke', peer.name || req.params.id, {
            device: peer.name || req.params.id, ip: peer.ip || '',
            auto: wasAuto ? 'was applied automatically - this device is now excluded from automatic EDR bypass' : undefined,
        });
        res.json({ ok: true, autoBypassExcluded: wasAuto });
    } catch (err) {
        console.error('Error removing bypass:', err.message);
        res.status(400).json({ error: err.message || 'Failed to remove the bypass' });
    }
});

// ─── Device tags & notes (operational metadata, stored app-side) ───
app.put('/api/peers/:id/meta', requireAdmin, async (req, res) => {
    try {
        const b = req.body || {};
        res.json(await setPeerMeta(req.params.id, { note: b.note, tags: b.tags }, await getViewer(req)));
    } catch (err) {
        console.error('Error saving peer meta:', err.message);
        res.status(400).json({ error: err.message || 'Failed to save' });
    }
});
// Bulk-add tags to the selected devices (merge - existing tags and notes untouched).
app.post('/api/peers/bulk-tags', requireAdmin, async (req, res) => {
    try {
        const b = req.body || {};
        res.json(await bulkTagPeers(b.ids, b.tags, await getViewer(req)));
    } catch (err) {
        res.status(400).json({ error: err.message || 'Failed to tag devices' });
    }
});

// Distinct tags in use (for the Peers tag filter + editor suggestions). Only meaningful
// for viewers who see the whole fleet - others get an empty list.
app.get('/api/peer-tags', async (req, res) => {
    try {
        const viewer = await getViewer(req);
        const seesAll = viewer.isAdmin || (viewer.perms && (viewer.perms['peers.all'] || viewer.perms['networks.manage']));
        res.json(seesAll ? await getAllPeerTags() : []);
    } catch (err) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Groups list (NetBird /api/groups) with usage counts - admin only. Keeps the
// users cache warm first so users_count is accurate.
app.get('/api/groups', async (req, res, next) => {
    // Needed by Temporary Access (group targets) AND by network management (routing peers by
    // peer-group) - either capability unlocks it; admins always pass.
    const viewer = await getViewer(req).catch(() => null);
    if (viewer && (viewer.isAdmin || (viewer.perms && (viewer.perms['temp.manage'] || viewer.perms['networks.manage'])))) return next();
    return res.status(403).json({ error: 'Forbidden' });
}, async (req, res) => {
    try {
        await ensureUsersFresh();
        res.json(await getGroups());
    } catch (err) {
        console.error('Error listing groups:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Expanded detail for one group (group detail page) - admin only.
app.get('/api/groups/:id', requireAdmin, async (req, res) => {
    try {
        await Promise.all([ensureUsersFresh(), ensurePeersFresh()]);
        const detail = await getGroupDetail(req.params.id);
        if (!detail) return res.status(404).json({ error: 'Group not found' });
        res.json(detail);
    } catch (err) {
        console.error('Error loading group detail:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Delete a group (admin only). Blocks the "All" group and surfaces NetBird's in-use error.
// Create a group (admin; official-dashboard parity). Works in tenant context too.
app.post('/api/groups', requireAdmin, async (req, res) => {
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true).' });
    try {
        const g = await createGroup((req.body || {}).name);
        audit(await getViewer(req), 'group.create', (g && g.name) || String((req.body || {}).name || ''));
        res.json(g);
    } catch (err) {
        console.error('Error creating group:', err.message);
        res.status(err.message && /required|too long/.test(err.message) ? 400 : 502).json({ error: err.message || 'Failed to create group' });
    }
});

app.delete('/api/groups/:id', requireAdmin, async (req, res) => {
    try {
        const label = await labelBeforeDelete('group', req.params.id);
        const out = await deleteGroup(req.params.id);
        audit(await getViewer(req), 'group.delete', label);
        res.json(out);
    } catch (err) {
        console.error('Error deleting group:', err.message);
        res.status(400).json({ error: err.message || 'Failed to delete group' });
    }
});

// Bulk-delete several groups at once (admin only). Each goes through deleteGroup, so the
// "All" group and groups still referenced by policies/routes/DNS are skipped with a reason.
app.post('/api/groups/bulk-delete', requireAdmin, async (req, res) => {
    try {
        const viewer = await getViewer(req);
        const ids = Array.isArray(req.body && req.body.ids) ? [...new Set(req.body.ids.filter(Boolean))] : [];
        if (!ids.length) return res.status(400).json({ error: 'ids is required' });
        let deleted = 0;
        const failed = [];
        for (const gid of ids) {
            try { await deleteGroup(gid); deleted++; }
            catch (e) { failed.push({ id: gid, error: e.message }); }
        }
        audit(viewer, 'group.bulk_delete', `${deleted} group(s)`, { deleted, failed: failed.length, ids });
        res.json({ deleted, failed });
    } catch (err) {
        console.error('Error bulk-deleting groups:', err.message);
        res.status(502).json({ error: err.message || 'Failed to delete groups' });
    }
});

// Replace a group's PEER membership (official dashboard: PUT /api/groups/{id} with the FULL desired
// peer id list - the frontend computes it for both add and remove). Admin only, read-only-guarded.
// The auto-managed "All" group is rejected (400) inside setGroupPeers.
// Rename a group (official: the header pencil). Only API-created groups; the "All" group and
// IdP-issued groups are rejected (400).
app.post('/api/groups/:id/rename', requireAdmin, async (req, res) => {
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true).' });
    try {
        const out = await renameGroup(req.params.id, (req.body || {}).name);
        audit(await getViewer(req), 'group.rename', out.name, {});
        res.json(out);
    } catch (err) {
        console.error('Error renaming group:', err.message);
        res.status(err.status || 502).json({ error: err.message || 'Failed to rename the group' });
    }
});

app.post('/api/groups/:id/peers', requireAdmin, async (req, res) => {
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true).' });
    try {
        const peers = Array.isArray(req.body && req.body.peers) ? req.body.peers : null;
        if (!peers) return res.status(400).json({ error: 'peers (array) is required' });
        const out = await setGroupPeers(req.params.id, peers);
        audit(await getViewer(req), 'group.peers', out.name, { count: out.count });
        res.json(out);
    } catch (err) {
        console.error('Error setting group peers:', err.message);
        res.status(err.status || 502).json({ error: err.message || 'Failed to update the group' });
    }
});

// Add/remove USERS to/from a group (official dashboard: per-user PUT /api/users/{id} with the
// updated auto_groups - group membership for users lives on the user, not the group). Body:
// { add?: string[], remove?: string[] } of user ids. Admin only, read-only-guarded. Best-effort
// per user; failures are reported. The auto-managed "All" group is rejected (400).
app.post('/api/groups/:id/users', requireAdmin, async (req, res) => {
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true).' });
    try {
        const add = Array.isArray(req.body && req.body.add) ? req.body.add : [];
        const remove = Array.isArray(req.body && req.body.remove) ? req.body.remove : [];
        if (!add.length && !remove.length) return res.status(400).json({ error: 'add or remove (array) is required' });
        const gid = req.params.id;
        const g = await netbirdGet('/api/groups/' + encodeURIComponent(gid)).catch(() => null);
        if (g && g.name === 'All') return res.status(400).json({ error: 'The "All" group is managed automatically - its members cannot be changed.' });
        const label = (g && g.name) || gid;
        const addRes = add.length ? await addUsersToGroup(gid, add) : { updated: 0, failed: [] };
        const remRes = remove.length ? await removeUsersFromGroup(gid, remove) : { updated: 0, failed: [] };
        const failed = [...addRes.failed, ...remRes.failed];
        audit(await getViewer(req), 'group.users', label, { added: addRes.updated, removed: remRes.updated, failed: failed.length });
        res.json({ ok: true, added: addRes.updated, removed: remRes.updated, failed });
    } catch (err) {
        console.error('Error updating group users:', err.message);
        res.status(err.status || 502).json({ error: err.message || 'Failed to update the group users' });
    }
});

app.get('/api/networks', async (req, res) => {
    try {
        const viewer = await getViewer(req);
        const [networks, grants] = await Promise.all([getNetworks(), getAllGrants()]);
        let groupNames = {};
        if (viewer.isAdmin) {
            const adGroups = await getAdGroups().catch(() => []);
            for (const g of adGroups) groupNames[g.id] = g.name;
        }
        const out = networks
            .map(n => {
                const grantedList = grants[n.id] || [];
                return {
                    ...n,
                    canEdit: canEditNetwork(viewer, n.id, grants),
                    canView: canViewNetwork(viewer, n.id, grants),
                    grants: viewer.isAdmin ? grantedList.map(g => ({ id: g.id, name: groupNames[g.id] || g.id, access: g.access, policySource: g.policySource })) : undefined,
                };
            })
            .filter(n => viewer.isAdmin || n.canView);

        if (!viewer.isAdmin && out.length === 0) {
            const allGranted = [...new Set(Object.values(grants).flat().map(g => g.id))];
            if (allGranted.length) {
                console.log(`[Networks] ${viewer.email || viewer.oid || 'user'} sees no networks. ` +
                    `sources → graph:${(viewer.adGroups || []).length} auto_groups:${(viewer.netbirdGroups || []).length} peerGroups:${(viewer.peerGroups || []).length} | ` +
                    `viewer groups (${(viewer.groups || []).length}): ${(viewer.groups || []).join(', ') || '∅'} | ` +
                    `granted ids: ${allGranted.join(', ')}`);
            }
        }
        res.json(out);
    } catch (err) {
        console.error('Error listing networks:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Create a new network (admin, or the 'networks.manage' permission)
app.post('/api/networks', requirePerm('networks.manage'), async (req, res) => {
    try {
        const { name, description } = req.body || {};
        if (!name || !String(name).trim()) return res.status(400).json({ error: 'name is required' });
        const out = await createNetwork({ name: String(name).trim(), description: description || '' });
        audit(await getViewer(req), 'network.create', String(name).trim());
        res.json(out);
    } catch (err) {
        console.error('Error creating network:', err.message);
        res.status(502).json({ error: err.message || 'Failed to create network' });
    }
});

app.put('/api/networks/:id', requirePerm('networks.manage'), async (req, res) => {
    try {
        const { name, description, allowDuplicates, allowCrossNetwork } = req.body || {};
        if ([allowDuplicates, allowCrossNetwork].some(v => v !== undefined && typeof v !== 'boolean')) {
            return res.status(400).json({ error: 'allowDuplicates and allowCrossNetwork must be true or false' });
        }
        let out = null;
        if (name !== undefined || description !== undefined) {
            if (!name || !String(name).trim()) return res.status(400).json({ error: 'name is required' });
            out = await updateNetwork(req.params.id, { name: String(name).trim(), description: description || '' }, { linkWrite: !!(await getViewer(req)).isAdmin });
        }
        if (allowDuplicates !== undefined) await setNetworkAllowDuplicates(req.params.id, allowDuplicates);
        if (allowCrossNetwork !== undefined) await setNetworkAllowCrossNetwork(req.params.id, allowCrossNetwork);
        const toggles = {
            ...(allowDuplicates !== undefined ? { allowDuplicates } : {}),
            ...(allowCrossNetwork !== undefined ? { allowCrossNetwork } : {}),
        };
        audit(await getViewer(req), 'network.update', (name && String(name).trim()) || req.params.id,
            Object.keys(toggles).length ? toggles : undefined);
        res.json(out || { ok: true });
    } catch (err) {
        console.error('Error updating network:', err.message);
        res.status(err.status === 409 ? 409 : 502).json({ error: err.message || 'Failed to update network' });
    }
});

// Delete a network and everything in it (admin, or the 'networks.manage' permission).
// Cascades resources + routers, cleaning up each resource's auto-created policy/group.
app.delete('/api/networks/:id', requirePerm('networks.manage'), async (req, res) => {
    try {
        const label = await labelBeforeDelete('network', req.params.id);
        const viewer = await getViewer(req);
        const out = await deleteNetwork(req.params.id, { admin: !!viewer.isAdmin, viewer });
        audit(viewer, 'network.delete', label);
        res.json(out);
    } catch (err) {
        console.error('Error deleting network:', err.message);
        res.status(400).json({ error: err.message || 'Failed to delete network' });
    }
});

// AD groups available for granting edit access (admin only)
app.get('/api/ad-groups', requireAdmin, async (req, res) => {
    try {
        res.json(await getAdGroups());
    } catch (err) {
        console.error('Error listing AD groups:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Set which AD groups may edit/view a network (admin only). Body: { grants: [{id, access}] };
// a legacy { groupIds: [...] } body is accepted as all-edit grants.
app.put('/api/networks/:id/grants', requireAdmin, async (req, res) => {
    try {
        const body = req.body || {};
        const grants = Array.isArray(body.grants)
            ? body.grants
            : (Array.isArray(body.groupIds) ? body.groupIds.map(id => ({ id, access: 'edit' })) : []);
        const saved = await setNetworkGrants(req.params.id, grants);
        const viewCount = saved.filter(g => g.access === 'view').length;
        audit(await getViewer(req), 'network.grants', await netLabel(req.params.id), { groupCount: saved.length, viewCount });
        res.json({ network_id: req.params.id, grants: saved });
    } catch (err) {
        console.error('Error saving network grants:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Template options (for the Add-resource form) - any logged-in user
app.get('/api/templates', async (req, res) => {
    try {
        res.json({ templates: await getTemplates() });
    } catch (err) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Template management (admin only)
app.post('/api/templates', requireAdmin, async (req, res) => {
    try {
        const { name, protocol, ports, description } = req.body || {};
        if (!name) return res.status(400).json({ error: 'name is required' });
        const t = await createTemplate({ name, protocol, ports, description });
        audit(await getViewer(req), 'template.create', name, { protocol, ports });
        res.json(t);
    } catch (err) {
        console.error('Error creating template:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.put('/api/templates/:id', requireAdmin, async (req, res) => {
    try {
        const { name, protocol, ports, description } = req.body || {};
        if (!name) return res.status(400).json({ error: 'name is required' });
        const t = await updateTemplate(parseInt(req.params.id, 10), { name, protocol, ports, description });
        audit(await getViewer(req), 'template.update', name, { protocol, ports });
        res.json(t);
    } catch (err) {
        console.error('Error updating template:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.delete('/api/templates/:id', requireAdmin, async (req, res) => {
    try {
        const id = parseInt(req.params.id, 10);
        const existing = await getTemplate(id);
        await deleteTemplate(id);
        audit(await getViewer(req), 'template.delete', existing ? existing.name : String(id));
        res.json({ status: 'ok' });
    } catch (err) {
        console.error('Error deleting template:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// ── Event filtering rules (admin) - which webhook traffic events are discarded ──
const FILTER_FIELDS = ['any_addr', 'source_addr', 'destination_addr', 'source_name', 'destination_name', 'protocol', 'direction', 'port'];
const FILTER_OPERATORS = ['contains', 'equals', 'starts_with', 'ends_with', 'regex'];

app.get('/api/filter-rules', requireAdmin, async (req, res) => {
    try {
        res.json({ rules: await getFilterRules(), builtinNoise: await getBuiltinNoise(), fields: FILTER_FIELDS, operators: FILTER_OPERATORS });
    } catch (err) {
        console.error('Error loading filter rules:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

function validateRule(body) {
    const { field, operator, value } = body || {};
    if (!FILTER_FIELDS.includes(field)) return 'invalid field';
    if (!FILTER_OPERATORS.includes(operator || 'contains')) return 'invalid operator';
    if (operator !== 'regex' && !String(value || '').trim()) return 'value is required';
    return null;
}

app.post('/api/filter-rules', requireAdmin, async (req, res) => {
    try {
        const err = validateRule(req.body);
        if (err) return res.status(400).json({ error: err });
        const b = req.body || {};
        const r = await createFilterRule(b);
        audit(await getViewer(req), 'filter.create', `${b.field} ${b.operator} ${b.value}`.trim());
        res.json(r);
    } catch (e) {
        console.error('Error creating filter rule:', e.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.put('/api/filter-rules/:id', requireAdmin, async (req, res) => {
    try {
        const id = parseInt(req.params.id, 10);
        const out = await updateFilterRule(id, req.body || {});
        const b = req.body || {};
        audit(await getViewer(req), 'filter.update', `${b.field || ''} ${b.operator || ''} ${b.value || ''}`.trim() || `#${id}`);
        res.json(out);
    } catch (e) {
        console.error('Error updating filter rule:', e.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.delete('/api/filter-rules/:id', requireAdmin, async (req, res) => {
    try {
        const id = parseInt(req.params.id, 10);
        await deleteFilterRule(id);
        audit(await getViewer(req), 'filter.delete', `#${id}`);
        res.json({ status: 'ok' });
    } catch (e) {
        console.error('Error deleting filter rule:', e.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Toggle the built-in broadcast/multicast noise filter
app.put('/api/filter-rules/settings/builtin-noise', requireAdmin, async (req, res) => {
    try {
        const enabled = !(req.body && req.body.enabled === false);
        await setBuiltinNoise(enabled);
        audit(await getViewer(req), 'filter.builtin_noise', enabled ? 'enabled' : 'disabled');
        res.json({ status: 'ok' });
    } catch (e) {
        console.error('Error saving builtin-noise setting:', e.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// ─── Purge stored events that match the filters (already-ingested "garbage") ───
// Restricted beyond requireAdmin to the EVENT_PURGE_ADMINS allow-list (destructive).
const SCAN_BATCH = 5000;

// Preview: scan the whole events table in batches, count rows that match the current filters,
// and return a small sample so the operator can verify before deleting.
app.get('/api/filter-rules/matching', requirePurgeAdmin, async (req, res) => {
    try {
        const cfg = await getFilterConfig();
        const SAMPLE = 100;
        let after = '', total = 0, scanned = 0;
        const sample = [];
        for (;;) {
            const rows = await scanEvents(after, SCAN_BATCH);
            if (!rows.length) break;
            scanned += rows.length;
            for (const row of rows) {
                if (await eventMatchesFilters(row, cfg)) {
                    total++;
                    if (sample.length < SAMPLE) sample.push(row);
                }
            }
            after = rows[rows.length - 1].id;
            if (rows.length < SCAN_BATCH) break;
        }
        res.json({ total, scanned, sample });
    } catch (e) {
        console.error('Error scanning matching events:', e.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Delete every stored event that matches the current filters. Audited.
app.post('/api/filter-rules/purge', requirePurgeAdmin, async (req, res) => {
    try {
        const cfg = await getFilterConfig();
        let after = '', deleted = 0;
        for (;;) {
            const rows = await scanEvents(after, SCAN_BATCH);
            if (!rows.length) break;
            after = rows[rows.length - 1].id;
            const ids = [];
            for (const r of rows) if (await eventMatchesFilters(r, cfg)) ids.push(r.id);
            if (ids.length) deleted += await deleteEventsByIds(ids);
            if (rows.length < SCAN_BATCH) break;
        }
        audit(await getViewer(req), 'events.purge_matched', '', { deleted });
        res.json({ deleted });
    } catch (e) {
        console.error('Error purging matching events:', e.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// ─── Apply main's filter rules to every tenant (REPLACE semantics) - main account only ───
// Overwrites each tenant's own rules + built-in-noise toggle with a copy of main's. Refused in
// tenant context (the X-Tenant-Account header is present) - propagation runs from main only.
app.post('/api/filter-rules/propagate', requireAdmin, async (req, res) => {
    if (req.headers['x-tenant-account']) return res.status(400).json({ error: 'Propagation runs from the main account only' });
    try {
        const out = await propagateFilterRules();
        audit(await getViewer(req), 'filter.propagate', '', { tenants: out.tenants, rules: out.rules });
        res.json(out);
    } catch (e) {
        console.error('Error propagating filter rules:', e.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// ─── Address blocklist - list readable by network editors (for inline checks); admin manages ───
app.get('/api/blocklist', requireNetworkEditor(), async (req, res) => {
    try {
        res.json(await getBlocklist());
    } catch (e) {
        console.error('Error listing blocklist:', e.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.post('/api/blocklist', requireAdmin, async (req, res) => {
    try {
        const value = req.body && req.body.value;
        if (!value || !String(value).trim()) return res.status(400).json({ error: 'value is required' });
        const out = await addBlocklistEntry(req.body);
        audit(await getViewer(req), 'blocklist.add', String(value).trim());
        res.json(out);
    } catch (e) {
        console.error('Error adding blocklist entry:', e.message);
        res.status(500).json({ error: e.message || 'Failed to add entry' });
    }
});

// Bulk add - e.g. addresses picked from a network's existing resources. Duplicates are skipped.
app.post('/api/blocklist/bulk', requireAdmin, async (req, res) => {
    try {
        const values = (req.body && req.body.values) || [];
        if (!Array.isArray(values) || !values.length) return res.status(400).json({ error: 'values is required' });
        const out = await addBlocklistEntries(values, req.body);
        const preview = values.slice(0, 8).map(v => String(v).trim()).filter(Boolean).join(', ');
        audit(await getViewer(req), 'blocklist.add',
            `${out.added} added${out.skipped ? ` · ${out.skipped} already blocked` : ''}: ${preview}${values.length > 8 ? '…' : ''}`);
        res.json(out);
    } catch (e) {
        console.error('Error bulk-adding blocklist entries:', e.message);
        res.status(500).json({ error: e.message || 'Failed to add entries' });
    }
});

app.put('/api/blocklist/:id', requireAdmin, async (req, res) => {
    try {
        const value = req.body && req.body.value;
        if (!value || !String(value).trim()) return res.status(400).json({ error: 'value is required' });
        await updateBlocklistEntry(parseInt(req.params.id, 10), req.body);
        audit(await getViewer(req), 'blocklist.update', String(value).trim());
        res.json({ status: 'ok' });
    } catch (e) {
        console.error('Error updating blocklist entry:', e.message);
        res.status(500).json({ error: e.message || 'Failed to update entry' });
    }
});

app.delete('/api/blocklist/:id', requireAdmin, async (req, res) => {
    try {
        await deleteBlocklistEntry(parseInt(req.params.id, 10));
        audit(await getViewer(req), 'blocklist.delete', `#${req.params.id}`);
        res.json({ status: 'ok' });
    } catch (e) {
        console.error('Error deleting blocklist entry:', e.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// ─── Apply main's blocklist to every tenant (REPLACE semantics) - main account only ───
// Overwrites each tenant's own entries with a copy of main's, SKIPPING network-scoped entries
// ('only'/'except' reference main-account network ids that do not exist under a tenant). Refused
// in tenant context (the X-Tenant-Account header is present) - propagation runs from main only.
app.post('/api/blocklist/propagate', requireAdmin, async (req, res) => {
    if (req.headers['x-tenant-account']) return res.status(400).json({ error: 'Propagation runs from the main account only' });
    try {
        const out = await propagateBlocklist();
        audit(await getViewer(req), 'blocklist.propagate', '', { tenants: out.tenants, copied: out.copied, skipped: out.skipped });
        res.json(out);
    } catch (e) {
        console.error('Error propagating blocklist:', e.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Scan existing NetBird resources for addresses matching an "enforce" blocklist entry (admin, read-only).
app.get('/api/blocklist/matching', requireAdmin, async (req, res) => {
    try {
        res.json(await scanBlockedResources());
    } catch (e) {
        console.error('Error scanning blocked resources:', e.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Apply the blocklist to EXISTING resources - disable/delete matches. Destructive; blocked in read-only.
app.post('/api/blocklist/enforce', requireAdmin, async (req, res) => {
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true) - enforcing the blocklist would modify NetBird resources.' });
    try {
        const ids = Array.isArray(req.body && req.body.ids) ? req.body.ids : null;
        const out = await enforceBlockedResources(ids);
        audit(await getViewer(req), 'blocklist.enforce', `${out.disabled} disabled · ${out.deleted} deleted`,
            { disabled: out.disabled, deleted: out.deleted, skipped: out.skipped, failed: out.failed, total: out.total });
        res.json(out);
    } catch (e) {
        console.error('Error enforcing blocklist:', e.message);
        res.status(500).json({ error: e.message || 'Failed to enforce blocklist' });
    }
});

// ─── Temporary access grants (admin only; NetBird writes blocked in read-only) ───
// ─── Recurring access rules (spawn a normal temp grant on each scheduled window) ───
app.get('/api/recurring-access', requirePerm('temp.manage'), async (req, res) => {
    try {
        res.json(await listRecurringAccess());
    } catch (e) {
        res.status(500).json({ error: 'Internal server error' });
    }
});
app.post('/api/recurring-access', requirePerm('temp.manage'), async (req, res) => {
    try {
        res.json(await createRecurringAccess(req.body || {}, await getViewer(req)));
    } catch (e) {
        res.status(400).json({ error: e.message || 'Failed to create rule' });
    }
});
app.put('/api/recurring-access/:id', requirePerm('temp.manage'), async (req, res) => {
    try {
        res.json(await updateRecurringAccess(parseInt(req.params.id, 10), req.body || {}, await getViewer(req)));
    } catch (e) {
        res.status(400).json({ error: e.message || 'Failed to update rule' });
    }
});
app.delete('/api/recurring-access/:id', requirePerm('temp.manage'), async (req, res) => {
    try {
        res.json(await deleteRecurringAccess(parseInt(req.params.id, 10), await getViewer(req)));
    } catch (e) {
        res.status(400).json({ error: e.message || 'Failed to delete rule' });
    }
});

app.get('/api/temporary-access', requirePerm('temp.manage'), async (req, res) => {
    try {
        res.json(await listTemporaryAccessGrants());
    } catch (e) {
        console.error('Error listing temporary access grants:', e.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.post('/api/temporary-access', requirePerm('temp.manage'), async (req, res) => {
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true) - granting access is disabled.' });
    try {
        const out = await createTemporaryAccessGrant(req.body || {}, await getViewer(req));
        res.json(out);
    } catch (e) {
        console.error('Error creating temporary access grant:', e.message);
        res.status(400).json({ error: e.message || 'Failed to grant access' });
    }
});

app.put('/api/temporary-access/:id', requirePerm('temp.manage'), async (req, res) => {
    try {
        const out = await extendTemporaryAccessGrant(parseInt(req.params.id, 10), req.body || {}, await getViewer(req));
        res.json(out);
    } catch (e) {
        console.error('Error extending temporary access grant:', e.message);
        res.status(400).json({ error: e.message || 'Failed to extend grant' });
    }
});

app.post('/api/temporary-access/:id/revoke', requirePerm('temp.manage'), async (req, res) => {
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true) - revoking access is disabled.' });
    try {
        const out = await revokeTemporaryAccessGrant(parseInt(req.params.id, 10), { trigger: 'manual', actor: await getViewer(req) });
        if (out && out.error) return res.status(500).json({ error: out.error });
        res.json(out);
    } catch (e) {
        console.error('Error revoking temporary access grant:', e.message);
        res.status(500).json({ error: e.message || 'Failed to revoke grant' });
    }
});

app.delete('/api/temporary-access/:id', requirePerm('temp.manage'), async (req, res) => {
    try {
        res.json(await deleteTemporaryAccessGrant(parseInt(req.params.id, 10), await getViewer(req)));
    } catch (e) {
        console.error('Error deleting temporary access grant:', e.message);
        res.status(400).json({ error: e.message || 'Failed to delete grant' });
    }
});

// Create a new client (resource + policy) in a network - admins or permitted users
app.post('/api/networks/:id/resources', async (req, res) => {
    try {
        const viewer = await getViewer(req);
        const grants = await getAllGrants();
        if (!canEditNetwork(viewer, req.params.id, grants)) {
            return res.status(403).json({ error: 'Forbidden - you cannot edit this network' });
        }
        const { name, address, description, groups, policies } = req.body || {};
        if (!name || !address) return res.status(400).json({ error: 'name and address are required' });
        // Blocklist blocks everyone EXCEPT admins - an admin may knowingly override (audited).
        const blocked = addressBlockedForNetwork(address, req.params.id, await getBlocklist());
        if (blocked && !viewer.isAdmin) return res.status(400).json({ error: `Address "${address}" is blocked for this network (matches "${blocked}" on the blocklist).` });
        if (blocked) audit(viewer, 'blocklist.override', name, { network: await netLabel(req.params.id), address, rule: blocked });

        const finalPolicies = await resolvePolicySources(viewer, req.params.id, grants, policies);
        let result;
        try {
            result = await createClientResource(req.params.id, { name, address, description, groups, policies: finalPolicies, allowBlocked: viewer.isAdmin }, { wildcardAllowed: viewer.isAdmin || managesNetworks(viewer) });
        } catch (err) {
            // The resource exists, but not all of its access policies: audited as a create, and the
            // answer names the resource so the user can finish it on the network page.
            if (err.code === 'RESOURCE_CREATED_POLICY_FAILED') {
                const rid = (err.resource && err.resource.id) || '';
                console.error(`Resource "${name}" (${rid}) created, but an access policy failed: ${err.cause}`);
                audit(viewer, 'resource.create', name, {
                    network: await netLabel(req.params.id), address, resourceId: rid, account: currentTenantAccount() || 'main',
                    policies: (finalPolicies || []).length, policiesSaved: false,
                });
                return res.status(502).json({ error: err.message, code: err.code, resource: { id: rid } });
            }
            // No answer, or one without an id: the resource may or may not exist.
            if (err.code === 'RESOURCE_UNCONFIRMED') {
                console.error(`Resource "${name}" (${address}) not confirmed by NetBird: ${err.cause}`);
                return res.status(502).json({ error: err.message, code: err.code });
            }
            throw err;
        }
        console.log(`[${new Date().toISOString()}] ${viewer.email || 'user'} added resource "${name}" (${address}) to network ${req.params.id}`);
        audit(viewer, 'resource.create', name, { network: await netLabel(req.params.id), address, resourceId: (result.resource && result.resource.id) || '', policies: (finalPolicies || []).length });
        res.json({ status: 'ok', ...result });
    } catch (err) {
        console.error('Error creating resource:', err.message);
        res.status([400, 403].includes(err.status) ? err.status : 502).json({ error: err.message || 'Failed to create resource', code: 'RESOURCE_CREATE_FAILED' });
    }
});

// Edit a resource - admins or permitted users
app.put('/api/networks/:id/resources/:rid', async (req, res) => {
    try {
        const viewer = await getViewer(req);
        const grants = await getAllGrants();
        if (!canEditNetwork(viewer, req.params.id, grants)) return res.status(403).json({ error: 'Forbidden' });
        const { name, address, description, groups, policies } = req.body || {};
        if (!name || !address) return res.status(400).json({ error: 'name and address are required' });
        // The resource must belong to this network before anything below reads or changes it.
        await getResourceInNetwork(req.params.id, req.params.rid);
        // Blocklist blocks everyone EXCEPT admins - an admin may knowingly override (audited).
        const blocked = addressBlockedForNetwork(address, req.params.id, await getBlocklist());
        if (blocked && !viewer.isAdmin) return res.status(400).json({ error: `Address "${address}" is blocked for this network (matches "${blocked}" on the blocklist).` });
        if (blocked) audit(viewer, 'blocklist.override', name, { network: await netLabel(req.params.id), address, rule: blocked });
        // The policy replacement below must not change access it can't reproduce - check it BEFORE
        // saving anything, so a refusal leaves the resource and its policies untouched.
        if (policies !== undefined) await checkResourcePolicySync(req.params.rid, policies, { isAdmin: !!viewer.isAdmin, resourceName: name });
        const out = await editResource(req.params.id, req.params.rid, { name, address, description, groups, allowBlocked: viewer.isAdmin, wildcardAllowed: viewer.isAdmin || managesNetworks(viewer) });
        // Replace the resource's access policies (source groups / protocol / ports) if provided
        let policyError = null;
        if (policies !== undefined) {
            const finalPolicies = await resolvePolicySources(viewer, req.params.id, grants, policies);
            await syncResourcePolicies(req.params.id, req.params.rid, finalPolicies, { isAdmin: !!viewer.isAdmin }).catch(e => { console.error('Policy sync:', e.message); policyError = e; });
        }
        audit(viewer, 'resource.update', name, { network: await netLabel(req.params.id), address, ...(policyError ? { policySyncFailed: policyError.message } : {}) });
        // The resource itself is saved at this point; say plainly that its access policies are not.
        if (policyError) {
            const what = policyError.partial
                ? 'its access policies were only partly updated - review them on the Policies page'
                : 'its access policies were not changed';
            return res.status(policyError.status === 409 ? 409 : 502).json({ error: `The resource was saved, but ${what}: ${policyError.message}`, partial: true, resource: out });
        }
        res.json({ status: 'ok', resource: out });
    } catch (err) {
        console.error('Error editing resource:', err.message);
        res.status([400, 403, 404, 409].includes(err.status) ? err.status : 502).json({ error: err.message || 'Failed to edit resource' });
    }
});

// Enable / disable a resource (the official dashboard's Disable action) - admins or permitted
// users. A disabled resource stays configured but is unreachable until re-enabled.
app.post('/api/networks/:id/resources/:rid/enabled', async (req, res) => {
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true).' });
    try {
        const viewer = await getViewer(req);
        const grants = await getAllGrants();
        if (!canEditNetwork(viewer, req.params.id, grants)) return res.status(403).json({ error: 'Forbidden' });
        const enabled = !!(req.body && req.body.enabled);
        const out = await setResourceEnabled(req.params.id, req.params.rid, enabled);
        audit(viewer, 'resource.update', (out && out.name) || req.params.rid, { network: await netLabel(req.params.id), enabled });
        res.json({ status: 'ok', resource: out });
    } catch (err) {
        console.error('Error toggling resource:', err.message);
        res.status(502).json({ error: err.message || 'Failed to update resource' });
    }
});

// Delete a resource (+ cleanup of its auto-created policy/group) - admins or permitted users
app.delete('/api/networks/:id/resources/:rid', async (req, res) => {
    try {
        const viewer = await getViewer(req);
        const grants = await getAllGrants();
        if (!canEditNetwork(viewer, req.params.id, grants)) return res.status(403).json({ error: 'Forbidden' });
        // Resolve the resource's NAME before it's gone - the audit target should be readable.
        let rname = req.params.rid;
        try { rname = (((await getNetworkDetail(req.params.id)).resources || []).find(r => r && r.id === req.params.rid) || {}).name || rname; } catch { /* keep the id */ }
        await deleteResource(req.params.id, req.params.rid, { linkAdminDelete: !!viewer.isAdmin });
        console.log(`[${new Date().toISOString()}] ${viewer.email || 'user'} deleted resource ${req.params.rid} from network ${req.params.id}`);
        audit(viewer, 'resource.delete', rname, { network: await netLabel(req.params.id) });
        res.json({ status: 'ok' });
    } catch (err) {
        console.error('Error deleting resource:', err.message);
        res.status([404, 409].includes(err.status) ? err.status : 502).json({ error: err.message || 'Failed to delete resource' });
    }
});

// Billed users (from the latest stored NetBird "billing usage updated" event) - admin only.
app.get('/api/billing-summary', requireAdmin, async (req, res) => {
    try {
        res.json(await getBillingSummary());
    } catch (err) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Duplicate-address conflict scan: same-address resources whose audiences overlap - the
// users named here get nondeterministic access. Feeds the network-page warning banner
// and the dashboard's Needs Attention feed.
app.get('/api/resource-conflicts', requirePerm('networks.manage'), async (req, res) => {
    try {
        res.json({ conflicts: await scanResourceConflicts() });
    } catch (err) {
        console.error('Error scanning resource conflicts:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Report-only hygiene sweep (Cleanup page): dangling policies, groups unused everywhere,
// unreachable resources, long-unseen devices. Reads caches only - never deletes anything.
app.get('/api/cleanup-scan', requireAdmin, async (req, res) => {
    try {
        res.json(await scanCleanup({ staleDays: parseInt(req.query.stale_days, 10) || 30 }));
    } catch (err) {
        console.error('Error running cleanup scan:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Mark / unmark a Cleanup finding as deliberately ignored (e.g. a resource kept WITHOUT
// default policies on purpose, reachable only via access requests). Audited.
app.post('/api/cleanup-scan/ignore', requireAdmin, async (req, res) => {
    try {
        const b = req.body || {};
        const viewer = await getViewer(req);
        const ignore = b.ignore !== false;
        await setCleanupIgnore({ category: b.category, id: b.id, ignore }, viewer);
        audit(viewer, ignore ? 'cleanup.ignore' : 'cleanup.unignore', `${b.category}: ${b.name || b.id}`);
        res.json({ ok: true });
    } catch (err) {
        res.status(400).json({ error: err.message || 'Failed to update ignore' });
    }
});

// Merge duplicate resources (identical address) into one: policies re-pointed at the
// survivor, group memberships unioned, the rest deleted. Fixes NetBird's nondeterministic
// handling of several resources sharing one address.
app.post('/api/networks/:id/resources/merge', requirePerm('networks.manage'), async (req, res) => {
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true).' });
    try {
        const ids = Array.isArray(req.body && req.body.ids) ? req.body.ids : [];
        const out = await mergeResources(req.params.id, ids, req.body && req.body.keepId);
        audit(await getViewer(req), 'resource.merge', out.keptName, {
            network: await netLabel(out.keptNetworkId || req.params.id),
            merged: out.deleted.join(', '),
            movedPolicies: out.movedPolicies,
            ...(out.crossNetwork ? { crossNetwork: 'yes - all traffic now routes via the surviving network' } : {}),
        });
        res.json(out);
    } catch (err) {
        console.error('Error merging resources:', err.message);
        res.status(err.status === 409 ? 409 : 502).json({ error: err.message || 'Failed to merge resources' });
    }
});

// Move resources to ANOTHER network: recreate there (name/address/groups/enabled), re-point
// every policy targeting them, delete the originals - per-resource, with rollback on failure.
app.post('/api/networks/:id/resources/move', requirePerm('networks.manage'), async (req, res) => {
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true).' });
    try {
        const ids = Array.isArray(req.body && req.body.ids) ? req.body.ids : [];
        const out = await moveResources(req.params.id, ids, req.body && req.body.targetNetworkId);
        audit(await getViewer(req), 'resource.move', out.moved.join(', ') || `${ids.length} resource(s)`, {
            from: await netLabel(req.params.id),
            to: out.targetNetworkName,
            ...(out.failed.length ? { failed: out.failed.map(f => `${f.name} (${f.error})`).join(' · ') } : {}),
        });
        res.json(out);
    } catch (err) {
        console.error('Error moving resources:', err.message);
        res.status(err.status === 409 ? 409 : 502).json({ error: err.message || 'Failed to move resources' });
    }
});

// Bulk-delete several resources at once (each removes its dedicated policy/group too).
// Admin only - regular network editors can still delete resources one at a time.
app.post('/api/networks/:id/resources/bulk-delete', requirePerm('networks.manage'), async (req, res) => {
    try {
        const viewer = await getViewer(req);
        const ids = Array.isArray(req.body && req.body.ids) ? [...new Set(req.body.ids.filter(Boolean))] : [];
        if (!ids.length) return res.status(400).json({ error: 'ids is required' });
        let deleted = 0;
        const failed = [];
        for (const rid of ids) {
            try { await deleteResource(req.params.id, rid, { linkAdminDelete: !!viewer.isAdmin }); deleted++; }
            catch (e) { failed.push({ id: rid, error: e.message }); }
        }
        console.log(`[${new Date().toISOString()}] ${viewer.email || 'user'} bulk-deleted ${deleted}/${ids.length} resources from network ${req.params.id}`);
        audit(viewer, 'resource.bulk_delete', `${deleted} resource(s)`, { network: await netLabel(req.params.id), deleted, failed: failed.length });
        res.json({ deleted, failed });
    } catch (err) {
        console.error('Error bulk-deleting resources:', err.message);
        res.status(502).json({ error: err.message || 'Failed to delete resources' });
    }
});

// All network grants (admin panel) - admin only
app.get('/api/network-grants', requireAdmin, async (req, res) => {
    try {
        res.json(await getAllGrants());
    } catch (err) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.post('/api/networks/:id/routers', async (req, res) => {
    try {
        const viewer = await getViewer(req);
        const grants = await getAllGrants();
        if (!canEditNetwork(viewer, req.params.id, grants)) return res.status(403).json({ error: 'Forbidden - you cannot edit this network' });
        const { peer, peerGroups, metric, masquerade, enabled } = req.body || {};
        if (!peer && !(Array.isArray(peerGroups) && peerGroups.length)) {
            return res.status(400).json({ error: 'a peer or at least one peer group is required' });
        }
        if (peer) {
            const owner = peerListOwner(viewer);
            if (owner !== null) {
                await ensurePeersFresh();
                if (!(await getAllPeers(owner)).some(x => x.id === String(peer))) {
                    return res.status(403).json({ error: 'You can only add your own devices as routing peers.' });
                }
            }
        } else if (!viewer.isAdmin && !managesNetworks(viewer)) {
            return res.status(403).json({ error: 'Only admins and network managers can add a peer group as a routing peer.' });
        }
        const out = await createNetworkRouter(req.params.id, { peer, peerGroups, metric, masquerade, enabled }, { linkWrite: !!viewer.isAdmin });
        audit(viewer, 'router.create', peer || (peerGroups || []).join(', '), { network: await netLabel(req.params.id) });
        res.json({ status: 'ok', router: out });
    } catch (err) {
        console.error('Error adding routing peer:', err.message);
        res.status([400, 409].includes(err.status) ? err.status : 502).json({ error: err.message || 'Failed to add routing peer' });
    }
});

// Delete a routing peer (router) from a network
app.delete('/api/networks/:id/routers/:rid', async (req, res) => {
    try {
        const viewer = await getViewer(req);
        const grants = await getAllGrants();
        if (!canEditNetwork(viewer, req.params.id, grants)) return res.status(403).json({ error: 'Forbidden' });
        await deleteNetworkRouter(req.params.id, req.params.rid, { linkWrite: !!viewer.isAdmin });
        audit(viewer, 'router.delete', req.params.rid, { network: await netLabel(req.params.id) });
        res.json({ status: 'ok' });
    } catch (err) {
        console.error('Error deleting routing peer:', err.message);
        res.status(err.status === 409 ? 409 : 502).json({ error: err.message || 'Failed to delete routing peer' });
    }
});

app.get('/api/networks/:id/policy-options', async (req, res) => {
    try {
        const viewer = await getViewer(req);
        const grants = await getAllGrants();
        if (!canEditNetwork(viewer, req.params.id, grants) && !viewer.isAdmin) {
            return res.status(403).json({ error: 'Forbidden' });
        }
        const scope = await policySourceScope(viewer, req.params.id, grants);
        const defaults = scope.anyGroup ? await defaultPolicySourceGroups(req.params.id, grants) : scope.defaults;
        const defaultIds = defaults.map(g => g.id);
        const defaultProfileIds = await getNetworkDefaultProfiles(req.params.id);
        const allGroups = (viewer.isAdmin || managesNetworks(viewer)) ? await getNetbirdGroups() : null;
        const policySources = scope.anyGroup
            ? { canChoose: true, groups: allGroups, defaultIds }
            : { canChoose: scope.canChoose, groups: scope.allowed, defaultIds };
        res.json(allGroups
            ? { canChoose: true, groups: allGroups, defaultIds, defaultProfileIds, policySources }
            : { canChoose: scope.canChoose, groups: scope.allowed, defaultIds, defaultProfileIds, policySources });
    } catch (err) {
        console.error('Error loading policy options:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.get('/api/networks/:id/detail', async (req, res) => {
    try {
        const viewer = await getViewer(req);
        const grants = await getAllGrants();
        if (!canViewNetwork(viewer, req.params.id, grants)) {
            return res.status(403).json({ error: 'Forbidden' });
        }
        const detail = await getNetworkDetail(req.params.id);
        if (detail.networkMissing) {
            return res.status(404).json({ error: "This network doesn't exist in NetBird. It may have been deleted." });
        }
        if (!detail.networkListed) {
            return res.status(502).json({ error: "NetBird didn't answer for this network." });
        }
        res.json(detail);
    } catch (err) {
        console.error('Error loading network detail:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// All access-control policies (read-only overview). Admin-only - this is global config.
app.get('/api/policies', requireAdmin, async (req, res) => {
    try {
        res.json(await getAllPolicies());
    } catch (err) {
        console.error('Error loading policies:', err.message);
        res.status(500).json({ error: 'Failed to load policies' });
    }
});

// Validate the admin policy editor payload (shared by create + update).
function validatePolicyInput(body) {
    const b = body || {};
    if (!b.name || !String(b.name).trim()) return 'A policy name is required.';
    // preserveRules = multi-rule policy saved by the single-rule editor: only name /
    // description / enabled / posture change, the existing rules are kept verbatim -
    // there's nothing else to validate here.
    if (b.preserveRules) return null;
    // rulesFromPolicyId = Duplicate: the rules are copied server-side from that policy.
    if (b.rulesFromPolicyId) return typeof b.rulesFromPolicyId === 'string' && b.rulesFromPolicyId.trim() ? null : 'Invalid policy to duplicate.';
    if (!Array.isArray(b.sources) || !b.sources.filter(Boolean).length) return 'At least one source group is required.';
    // A rule targets EITHER destination groups OR one specific resource (destinationResource) -
    // resource-targeted policies (a resource's Access Control edited from the Policies page)
    // legitimately have no destination groups.
    const resourceTargeted = !!(b.destinationResource && (b.destinationResource.id || typeof b.destinationResource === 'string'));
    if (!resourceTargeted && (!Array.isArray(b.destinations) || !b.destinations.filter(Boolean).length)) return 'At least one destination group is required.';
    return null;
}

// Create an access-control policy (admin only).
app.post('/api/policies', requireAdmin, async (req, res) => {
    try {
        const err = validatePolicyInput(req.body);
        if (err) return res.status(400).json({ error: err });
        const out = await createPolicy(req.body);
        audit(await getViewer(req), 'policy.create', String(req.body.name).trim());
        res.json(out);
    } catch (err) {
        console.error('Error creating policy:', err.message);
        res.status(err.status === 400 ? 400 : 502).json({ error: err.message || 'Failed to create policy' });
    }
});

// Update an access-control policy (admin only).
app.put('/api/policies/:id', requireAdmin, async (req, res) => {
    try {
        const err = validatePolicyInput(req.body);
        if (err) return res.status(400).json({ error: err });
        const out = await updatePolicy(req.params.id, req.body);
        audit(await getViewer(req), 'policy.update', String(req.body.name || req.params.id).trim());
        res.json(out);
    } catch (err) {
        console.error('Error updating policy:', err.message);
        res.status(err.status === 400 ? 400 : 502).json({ error: err.message || 'Failed to update policy' });
    }
});

// Tidy Names: preview which resource policies would be renamed by the naming template.
app.get('/api/policies/tidy-names', requireAdmin, async (req, res) => {
    try {
        res.json(await policyRenamePlan());
    } catch (e) {
        console.error('Error planning policy renames:', e.message);
        res.status(500).json({ error: e.message || 'Failed to plan renames' });
    }
});

// Apply the selected renames. Re-plans server-side, so only current proposals are applied.
app.post('/api/policies/tidy-names', requireAdmin, async (req, res) => {
    if (NETBIRD_READONLY) return res.status(403).json({ error: 'This instance is read-only (NETBIRD_READONLY=true).' });
    try {
        const out = await applyPolicyRenames((req.body && req.body.ids) || []);
        audit(await getViewer(req), 'policy.rename', `${out.renamed} renamed${out.failed ? ` · ${out.failed} failed` : ''}`);
        res.json(out);
    } catch (e) {
        console.error('Error applying policy renames:', e.message);
        res.status(500).json({ error: e.message || 'Failed to rename policies' });
    }
});

// Delete an access-control policy (admin only).
app.delete('/api/policies/:id', requireAdmin, async (req, res) => {
    try {
        const label = await labelBeforeDelete('policy', req.params.id);
        const out = await deletePolicy(req.params.id);
        audit(await getViewer(req), 'policy.delete', label);
        res.json(out);
    } catch (err) {
        console.error('Error deleting policy:', err.message);
        res.status(502).json({ error: err.message || 'Failed to delete policy' });
    }
});

// Interactive API docs (Swagger UI) at /api/docs. The OpenAPI spec is introspected from the
// live router above, so it always matches the current routes. Admin-only (requireAdmin) so the
// endpoint list isn't exposed to regular users; "Try it out" reuses the admin's session.
{
    const swaggerUi = require('swagger-ui-express');
    const { buildOpenApiSpec } = require('./openapi');
    const spec = buildOpenApiSpec(app, { version: readVersion() });
    app.get('/api/docs/openapi.json', requireAdmin, (req, res) => res.json(spec));
    app.use('/api/docs', requireAdmin, swaggerUi.serve, swaggerUi.setup(spec, {
        customSiteTitle: 'NetBird Control API',
        customCss: '.swagger-ui .topbar { display: none }',
    }));
}

// Fallback to index.html for SPA
app.get('/{*splat}', (req, res) => { // Express 5 path syntax: any path, including /
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ─── Last-resort error handler ───
// OIDC callback failures are usually transient: two concurrent logins raced, and one overwrote
// (state mismatch, rejected code) or consumed (missing auth_verification cookie) the other's
// transaction. A fresh attempt succeeds, so restart the login instead of showing an error.
// Up to MAX_LOGIN_RETRIES times: each restart goes through /login?retry=N, which stores N in the
// new login's state (getLoginState above), and a failure past the limit stops with a message.
// The count travels in the state URL parameter, not a cookie, so a browser that drops cookies
// can't loop. More than one retry because a session cap expiring sends every open tab to login at
// once, and the tabs keep overwriting each other's transaction until one finishes; the others
// then find a session (/login bounces them back). OAUTH_INVALID_RESPONSE also covers real
// provider errors (wrong alg, no id_token) - the limit bounds those too. Everything else gets a
// clean 500 - stack traces never reach the browser.
function oidcCallbackRecoverable(err) {
    if (!err) return false;
    if (err.error === 'invalid_grant' || err.error === 'OAUTH_INVALID_RESPONSE') return true;
    return String(err.message || '').startsWith('"auth_verification" cookie not found');
}
// The page a failed login started from. A login started by /login carries '/login?returnTo=<page>'
// (or '/login?retry=N&returnTo=<page>'): unwrap it, so restarts don't nest one level per attempt.
function loginStateReturnTo(state) {
    try {
        const url = new URL(String(state.returnTo || '/'), 'http://app.invalid');
        const rt = url.pathname === '/login' ? (url.searchParams.get('returnTo') || '/') : url.pathname + url.search + url.hash;
        encodeURIComponent(rt); // throws on a lone surrogate - fall back to Home below
        return rt;
    } catch {
        return '/';
    }
}
app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    // A body the JSON parser couldn't read: answered without logging the error object, which
    // carries the raw body (it may hold a launch ticket, a password or a token).
    if (err && (err.type === 'entity.parse.failed' || err.type === 'entity.too.large')) {
        const tooLarge = err.type === 'entity.too.large';
        console.error(`Unreadable request body on ${req.method} ${req.path}: ${err.type}`);
        return res.status(tooLarge ? 413 : 400).json({ error: tooLarge ? 'The request body is too large.' : 'The request body is not valid JSON.' });
    }
    if (req.path === '/callback' && oidcCallbackRecoverable(err)) {
        const state = callbackState(req);
        const tries = Math.max(0, Number.parseInt(state.retry, 10) || 0);
        const returnTo = loginStateReturnTo(state);
        const reason = `${err.error || 'error'}: ${String(err.message || '').split('\n')[0]}`;
        if (tries >= MAX_LOGIN_RETRIES) {
            // Another tab signed in meanwhile: this one just goes back to the app.
            if (req.oidc && req.oidc.isAuthenticated()) {
                let origin = 'http://app.invalid';
                try { origin = new URL(process.env.BASE_URL).origin; } catch { /* keep the placeholder */ }
                return res.redirect(safeReturnTo(returnTo, origin));
            }
            console.error(`OIDC callback failed after ${tries} retries - stopping:`, reason);
            return res.status(400).send('Sign-in failed. <a href="/">Go to the start page</a> to try again; if it keeps failing, ask your administrator to check the SSO settings.');
        }
        console.warn(`OIDC callback failed (transient login race) - restarting login (retry ${tries + 1}):`, reason);
        // Tabs that fail together would restart together and keep breaking each other's login (a
        // failing callback also clears the other tab's transaction cookie). A short random delay
        // lets one finish first; the others then find a session at /login and go back to the app.
        setTimeout(() => res.redirect(`/login?retry=${tries + 1}&returnTo=${encodeURIComponent(returnTo)}`), crypto.randomInt(100, 900));
        return;
    }
    // The library refusing a signed-out request: a 401, which the SPA answers by signing in.
    // Expected, so not logged.
    if (err.name === 'UnauthorizedError' && err.status === 401) return sendSignInRequired(req, res);
    console.error('Unhandled error on', req.method, req.path, '-', err);
    if (req.path.startsWith('/api/')) return res.status(500).json({ error: 'Internal server error' });
    res.status(500).send('Something went wrong. Please go back and try again.');
});

// ─── Scheduler health tracking ───
// Every background job runs through tracked() so a failure is (a) logged and (b) kept
// in memory for the System Health page - a silently-broken expiry loop was previously
// invisible (.catch(() => {})). In-memory is fine: this app is single-instance.
const _schedHealth = {}; // name → { runs, failures, lastRunAt, lastOkAt, lastError, lastMs, consecFails, alerted }
const _bootAt = Date.now();
// Telegram alert fires on the TRANSITION into "repeatedly failing" (this many consecutive
// failures), and once more on recovery - never on every failing tick (a broken 60s job
// would otherwise spam an alert a minute) and not on a single transient blip.
const SCHED_ALERT_AFTER = 3;
async function tracked(name, fn) {
    const s = _schedHealth[name] || (_schedHealth[name] = { runs: 0, failures: 0, lastRunAt: null, lastOkAt: null, lastError: '', lastMs: 0, consecFails: 0, alerted: false });
    // Overlap guard: with N tenants a tick can outlast its interval - never run the same job
    // concurrently with itself (the skipped tick is simply picked up by the next interval).
    if (s.inFlight) return;
    s.inFlight = true;
    const run = trackedRun(name, s, fn);
    trackBackground(run);
    try { return await run; } finally { s.inFlight = false; }
}
const unit = (name, fn) => (leaderReady() ? tracked(name, fn) : undefined);
async function trackedRun(name, s, fn) {
    s.lastRunAt = new Date().toISOString();
    const t0 = Date.now();
    try {
        await fn();
        s.lastOkAt = new Date().toISOString();
        s.lastError = '';
        if (s.alerted) notifySchedJobAlert(name, { failed: false }).catch(() => { });
        s.consecFails = 0;
        s.alerted = false;
    } catch (e) {
        s.failures++;
        s.consecFails = (s.consecFails || 0) + 1;
        s.lastError = e.message || String(e);
        console.error('[Scheduler] job failed:', name, e.message);
        if (s.consecFails === SCHED_ALERT_AFTER && !s.alerted) {
            s.alerted = true;
            notifySchedJobAlert(name, { failed: true, failures: s.consecFails, error: s.lastError }).catch(() => { });
        }
    }
    s.lastMs = Date.now() - t0;
    s.runs++;
}

// ─── Leader election and shutdown ───
// Only the leader (lib/leader.js) runs the background jobs: the schedulers below, the start-up
// recovery and the Remote Access target sync. During a zero-downtime update the old and the new
// container run side by side; the old one keeps the lock until it exits.
let _shuttingDown = false;
const _leader = createLeader({
    Client: PgClient,
    connection: DB_CONNECTION,
    onLeader: leaderStartup,
    // Never keep running without the lock: Docker starts the container again.
    onFatal: () => process.exit(1),
});
const leaderReady = () => !_shuttingDown && _leader.isReady();
setLeaderCheck(leaderReady);
// A job tick that runs only on the ready leader.
const leaderOnly = (fn) => () => (leaderReady() ? settingsCurrent().then((current) => (current && leaderReady() ? fn() : undefined)) : undefined);

// Runs once this instance holds the lock; it becomes ready (and runs jobs) only if all of it
// succeeded. The previous leader is gone by now, so its work is really over.
async function leaderStartup() {
    // Settings saved on the previous leader while this instance was starting.
    await reloadConfigCaches();
    // Sessions a crash or restart left open, closed with an honest "end time unknown". This
    // instance's own sessions are not touched.
    const closed = await closeRemoteOrphans({ strict: true });
    if (closed) console.log(`[remote-access] closed ${closed} session(s) left open by a restart`);
    // 'running' flags of automations and grants that the previous leader left.
    await resetAllStuckRuns();
    await moveLedgerToIntegrations();
    tracked('remoteBrowser', remoteBrowser.leaderTick).catch(e => console.error('[remote-browser] first tick:', e.message));
    // Maintenance that must not hold the jobs back, as before: the one-time backfill of
    // approved_minutes, and the (tenant, timestamp DESC) log indexes, built CONCURRENTLY (minutes on
    // a big table), which log their own progress and heal an interrupted build on the next run.
    trackBackground(backfillApprovedDurations().catch(err => console.error('Approved-durations backfill error:', err.message)));
    trackBackground(ensureLogIndexes().catch(err => console.error('[Index] log index maintenance error:', err.message)));
    if (getTelegramConfig().enabled && getTelegramConfig().hasToken && process.env.BASE_URL) {
        trackBackground(telegramSetWebhook(process.env.BASE_URL)
            .then(r => console.log(`Telegram webhook: ${r && r.ok ? 'registered' : 'FAILED to register'}`))
            .catch(() => { }));
    }
}

const SHUTDOWN_BUDGET_MS = 25000;
function installShutdown(server) {
    let started = false;
    const onSignal = (signal) => {
        if (started) return;
        started = true;
        _shuttingDown = true;
        const deadline = Date.now() + SHUTDOWN_BUDGET_MS;
        const left = () => Math.max(0, deadline - Date.now());
        const within = (p, ms) => Promise.race([p, new Promise((resolve) => setTimeout(resolve, ms))]);
        const hardStop = setTimeout(() => {
            console.error('[shutdown] the deadline passed; exiting now');
            process.exit(0);
        }, SHUTDOWN_BUDGET_MS + 500);
        console.log(`[shutdown] ${signal} received: stopping`);
        let serverClosed = false;
        const closing = new Promise((resolve) => server.close(() => { serverClosed = true; resolve(); }));
        (async () => {
            try {
                await within(Promise.all([
                    shutdownRemoteSessions('The server is restarting. Open the session again in a moment.'),
                    remoteBrowser.shutdownWebTunnels('The server is restarting. Resume the session in a moment.'),
                ]), left());
                const unsent = await settleTelegramQueue(deadline - 1000);
                if (unsent) console.warn(`[shutdown] ${unsent} Telegram message(s) were not sent`);
                await within(closing, left());
                if (!serverClosed) {
                    console.warn('[shutdown] closing the connections still open');
                    server.closeAllConnections();
                }
                const work = backgroundWork();
                if (work.length) {
                    console.log(`[shutdown] waiting for ${work.length} background job(s)`);
                    await within(Promise.allSettled(work), Math.max(0, left() - 1000));
                }
                await within(_leader.stop(), Math.max(500, left()));
            } catch (e) {
                console.error('[shutdown] error:', e.message);
            }
            clearTimeout(hardStop);
            process.exit(0);
        })();
    };
    process.on('SIGTERM', () => onSignal('SIGTERM'));
    process.on('SIGINT', () => onSignal('SIGINT'));
}

// Start server after DB initialization
const START_BUDGET_MS = 240000;
const _startedAt = Date.now();
async function retryUntilStarted(what, fn) {
    for (let attempt = 1; ; attempt++) {
        try {
            return await fn();
        } catch (err) {
            if (Date.now() - _startedAt >= START_BUDGET_MS) throw err;
            console.error(`Could not ${what} (attempt ${attempt}): ${err.message}. Trying again.`);
            await new Promise((r) => setTimeout(r, Math.min(1000 * attempt, 10000)));
        }
    }
}

async function start() {
    try {
        // SSO is all or nothing: a partial SSO setup stops the start.
        const ssoMissing = missingSsoSettings(process.env);
        if (ssoMissing.length) throw new Error(`SSO is partially configured: set ${ssoMissing.join(', ')}, or clear every OIDC_* variable to run without login`);
        // No database password, or the public example one, stops the start before any connection.
        const dbProblem = dbPasswordProblem(process.env);
        if (dbProblem) throw new Error(dbProblem);
        await retryUntilStarted('prepare the database', () => initializeDatabase({ budgetMs: Math.max(1000, START_BUDGET_MS - (Date.now() - _startedAt)) }));
        // Browser remote access: inject the db.js helpers it needs, close sessions a crash or
        // restart left open (with an honest "end time unknown"), then run its timers. The re-check
        // reads NetBird; the sweep (lease, stale verification) needs no NetBird read.
        const remoteAccessDeps = {
            createSetupKey, scanResourceConflicts, removeUserManagedGroups, recordAudit, createClientResource, checkLaunchNetwork,
            isLeader: leaderReady,
            // Same rules as getViewer, but from the re-check's FRESH NetBird snapshot (the users and
            // peers mirrors behind getViewer refresh only every 10 minutes).
            stillPermitted: async ({ oid, email, userId, snap }) => {
                const u = (snap.users || []).find(x => x && x.id === userId);
                if (!u || u.is_blocked) return false;
                if (getRemoteAccessConfig().allowAll) return true;
                if (u.role === 'owner' || u.role === 'admin') return true;
                const peerGroups = (snap.peers || []).filter(p => p && p.user_id === userId)
                    .flatMap(p => (p.groups || []).map(g => (g && g.id) || g));
                const allNb = [...(u.auto_groups || []), ...peerGroups];
                const nbGroups = [...allNb, ...allNb.map(g => String(g).split('|').pop())];
                const permitted = (groups) => !!resolveFeaturePerms({ isAdmin: false, userId, oid, email: u.email || email, groups: [...new Set(groups.filter(Boolean))] })['remote.connect'];
                if (permitted(nbGroups)) return true;
                // Only Entra (Graph) membership can still grant it: that needs a fresh, successful
                // lookup - a failed or cached one never keeps a session open.
                const adGroups = await fetchUserGroupsFresh(oid).catch(() => null);
                if (adGroups === null) return null;
                if (!!ADMIN_GROUP_ID && adGroups.includes(ADMIN_GROUP_ID)) return true;
                return permitted([...adGroups, ...nbGroups]);
            },
        };
        setRemoteAccessDeps(remoteAccessDeps);
        remoteBrowser.setRemoteBrowserDeps({ stillPermitted: remoteAccessDeps.stillPermitted, isLeader: leaderReady });
        await retryUntilStarted('record the Remote Access start-up settling', beginRemoteTargetSettling);
        // Orphaned sessions are closed by the leader (leaderStartup), not by every instance that starts.
        setInterval(() => tracked('remoteAccessRecheck', recheckRemoteSessions), REMOTE_RECHECK_INTERVAL_MS);
        setInterval(sweepRemoteSessions, 15000);
        setInterval(leaderOnly(() => followRemoteTargetSettling().catch(e => console.error('[remote-access] settling:', e.message))), 15000);
        setInterval(() => remoteBrowser.watchAttached().catch(e => console.error('[remote-browser] watch:', e.message)), remoteBrowser.WATCH_INTERVAL_MS);
        const browserTick = leaderOnly(() => tracked('remoteBrowser', remoteBrowser.leaderTick));
        setTimeout(browserTick, 5000);
        setInterval(browserTick, remoteBrowser.LOOP_INTERVAL_MS);
        if (!NETBIRD_READONLY) {
            const raTick = leaderOnly(() => tracked('remoteAccessSync', reconcileRemoteAccess));
            setTimeout(raTick, 45000);
            setInterval(raTick, 10 * 60000);
        }
        ensureUsersFresh().catch(err => console.error('Initial user refresh error:', err.message));
        // Automation scheduler - clear crash-stuck 'running' flags, then poll due jobs. Skipped
        // entirely in read-only mode (it would only attempt blocked NetBird writes).
        if (!NETBIRD_READONLY) {
            // App-owned features (automations, grants, recurring, recertification) run per
            // account: forEachTenant services main ('') then each tenant in its own context, so
            // every account gets identical treatment against its OWN NetBird API + DB rows. A
            // single tenant iteration failing never blocks the rest - forEachTenant collects the
            // errors and throws one summary (which tracked() raises as the job alert, naming the
            // tenant). Request escalation / the weekly digest / anomaly alerts stay MAIN-only.
            // The 'running' flags a crash left are cleared by the leader (leaderStartup).
            const autoTick = leaderOnly(() => tracked('automations', () => forEachTenant(runDueAutomations)));
            setTimeout(autoTick, 15000);
            setInterval(autoTick, 60000);
            // Temporary-access expiry: revoke expired grants + keep active grants' groups in
            // sync with the users' current devices, on the same 60s cadence.
            const grantsTick = leaderOnly(async () => {
                await unit('grantExpiry', () => forEachTenant(revokeExpiredGrants));
                await unit('grantReconcile', () => forEachTenant(reconcileActiveGrants));
                await unit('grantCrashCleanup', () => forEachTenant(cleanupStuckCreatingGrants));
                await unit('bypassExpiry', () => forEachTenant(revokeExpiredBypasses));
                await unit('userIntents', () => forEachTenant(retryUserIntents));
                await unit('approvingRequests', reconcileApprovingRequests);
                await unit('requestEscalation', escalatePendingRequests);
                await unit('accessReviewDigest', sendAccessReviewDigest);
                await unit('trafficAnomalies', checkTrafficAnomalies);
                await unit('recurringAccess', () => forEachTenant(runRecurringAccess));
                await unit('recertification', () => forEachTenant(runRecertification));
            });
            setTimeout(grantsTick, 20000);
            setInterval(grantsTick, 60000);
        }

        // IP-assignment history: keep the ip↔user intervals current from the peers cache. Runs
        // in read-only mode too - it only reads NetBird and writes the app's own DB.
        const outboxTick = leaderOnly(() => tracked('outbox', deliverOutbox));
        setTimeout(outboxTick, 5000);
        setInterval(outboxTick, 15000);

        const ipTick = leaderOnly(() => tracked('ipHistorySync', () => forEachTenant(async () => { await ensurePeersFresh(); await syncIpAssignments(); })));
        setTimeout(ipTick, 10000);
        setInterval(ipTick, 60000);

        // Reverse-proxy access logs: copy NetBird Cloud's 7-day window into the app's own DB
        // (proxy_access_logs), so the app's Data Retention governs them. Read-only safe.
        const proxyLogsTick = leaderOnly(() => tracked('proxyLogsSync', () => forEachTenant(syncProxyAccessLogs)));
        setTimeout(proxyLogsTick, 15000);
        setInterval(proxyLogsTick, 5 * 60 * 1000);

        // Traffic Events API pull: the same 5-minute cadence, staggered off the proxy sync so two
        // multi-page NetBird walks never start together. Each account self-gates on its own opt-in
        // setting (disabled by default), so this is a no-op until someone turns it on. Read-only safe.
        const trafficPullTick = leaderOnly(() => tracked('trafficPull', () => forEachTenant(syncTrafficEvents)));
        setTimeout(trafficPullTick, 25000);
        setInterval(trafficPullTick, 5 * 60 * 1000);

        // Traffic event type recovery: NetBird's event stream sends UNKNOWN endpoint types and a
        // TYPE_UNKNOWN state; this refreshes each account's peer/resource index (used by ingest)
        // and fixes stored rows, old ones included. It first retries any log index that is still
        // missing (a no-op once all are built). Only writes the app's own DB - read-only safe.
        const eventTypesTick = leaderOnly(() => tracked('eventTypes', async () => {
            await ensureLogIndexes();
            await forEachTenant(reclassifyEventTypes);
        }));
        setTimeout(eventTypesTick, 40000);
        setInterval(eventTypesTick, 10 * 60 * 1000);

        // Audit Events API pull: the same 5-minute cadence, staggered off the traffic pull (25s) so
        // two multi-page NetBird walks never start together. Each account self-gates on its own
        // opt-in setting (disabled by default), so this is a no-op until someone turns it on.
        const auditPullTick = leaderOnly(() => tracked('auditPull', () => forEachTenant(syncAuditEvents)));
        setTimeout(auditPullTick, 35000);
        setInterval(auditPullTick, 5 * 60 * 1000);

        // NetBird Cloud status: alerts admins when an incident opens or closes on status.netbird.io.
        // Main account only; reads a public page, so it runs in read-only mode too.
        const cloudStatusTick = leaderOnly(() => tracked('netbirdCloudStatus', () => cloudStatus.checkForChanges(() => {
            const sec = getSecurityConfig();
            return { enabled: cloudStatusApplies(), alertsEnabled: sec.cloudStatusAlerts, emails: sec.cloudStatusEmails };
        })));
        setTimeout(cloudStatusTick, 60000);
        setInterval(cloudStatusTick, 5 * 60 * 1000);

        const overlapTick = leaderOnly(() => tracked('addressOverlaps', () => forEachTenant(checkAddressOverlaps)));
        setTimeout(overlapTick, 90000);
        setInterval(overlapTick, 15 * 60 * 1000);

        // Event retention purge - once per account (main + each tenant), each self-gating to once
        // per day and to ITS OWN configured window. Only touches the app's own DB (read-only safe);
        // per-account DELETEs are scoped to that account's rows.
        const retentionTick = leaderOnly(() => tracked('retentionPurge', () => forEachTenant(purgeOldEvents, { needsNetbird: false })));
        setTimeout(retentionTick, 30000);
        setInterval(retentionTick, 10 * 60 * 1000);

        // Weekly MSP digest: hourly tick that self-gates on enabled + the configured day/hour and a
        // once-a-day marker (msp_digest_last), sending the fleet snapshot to main's Telegram/emails.
        // Disabled by default (kill switch). Read-only safe (reads DB + sends notifications only).
        // Hour-precision jobs must fire AT the top of the hour - a boot-anchored hourly interval
        // drifts by the boot minute (a container started at 02:53 ran the "03:00" backup at 03:53).
        // One catch-up tick soon after boot (their at-or-after gates self-heal a missed window),
        // then ticks aligned to the next full hour + a small stagger.
        const scheduleHourlyAligned = (fn, bootDelayMs, staggerMs) => {
            setTimeout(fn, bootDelayMs);
            const msToNextHour = 3600_000 - (Date.now() % 3600_000);
            setTimeout(() => { fn(); setInterval(fn, 3600_000); }, msToNextHour + staggerMs);
        };
        const mspDigestTick = leaderOnly(() => tracked('mspDigest', sendMspDigest));
        scheduleHourlyAligned(mspDigestTick, 50000, 15000);

        // Internal encrypted backup: hourly tick that self-gates on enabled + the configured hour + a
        // once-a-day marker (internal_backup_last), writing an envelope-encrypted full backup to
        // BACKUP_DIR. Disabled by default (kill switch). Main-only, read-only safe (reads the DB +
        // writes a file); no passphrase needed at backup time (the public key encrypts).
        const internalBackupTickJob = leaderOnly(() => tracked('internalBackup', internalBackupTick));
        scheduleHourlyAligned(internalBackupTickJob, 55000, 20000);

        // MSP tenant token rotation: re-issues each tenant's managed service-user token when
        // it is within 30 days of its 365-day expiry. Hourly check; quiet when nothing is due.
        // Writes to NetBird (token create/delete) - skipped in read-only mode.
        if (!NETBIRD_READONLY) {
            const tenantTokenTick = leaderOnly(() => tracked('tenantTokenRotation', rotateTenantTokens));
            setTimeout(tenantTokenTick, 45000);
            setInterval(tenantTokenTick, 60 * 60 * 1000);
        }

        // A drain marker left by an interrupted update would keep this instance out of rotation.
        fs.rmSync(DRAIN_FILE, { force: true });
        setInterval(() => { _draining = fs.existsSync(DRAIN_FILE); }, 250).unref();
        const server = app.listen(PORT, '0.0.0.0', async () => {
            console.log(`NetBird Logs server running on port ${PORT}`);
            // The log indexes are built by the leader (leaderStartup), after the port is open.
            console.log(`Webhook endpoint: POST /api/webhook`);
            console.log(`Web UI: ${process.env.BASE_URL || `http://localhost:${PORT}`}`);
            if (NETBIRD_READONLY) console.log('NetBird writes: READ-ONLY (NETBIRD_READONLY=true) - all create/update/delete + automations are blocked');
            console.log(`Automation scheduler: ${NETBIRD_READONLY ? 'DISABLED (read-only mode)' : 'ENABLED (60s tick)'}`);
            if (await getWebhookToken()) { // boot log runs in the main account context (tnt() === '')
                console.log(`Webhook authentication: ENABLED (${WEBHOOK_AUTH_TOKEN ? 'env' : 'Settings → Webhook'})`);
            } else {
                console.log('Webhook authentication: DISABLED (set a token in Settings → Webhook or WEBHOOK_AUTH_TOKEN)');
            }
            if (AUTH_ENABLED) {
                console.log(`SSO authentication: ENABLED (Azure AD / OIDC) - admins by NetBird role`);
                if (!process.env.SESSION_SECRET) {
                    console.warn('!! SESSION_SECRET is not set - a random per-boot secret is used, so EVERY');
                    console.warn('!! restart logs all users out. Set SESSION_SECRET in .env to fix this.');
                }
            } else {
                console.warn('!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!');
                console.warn('!! SSO authentication: DISABLED - EVERYONE who can reach this app has FULL');
                console.warn('!! ADMIN access, including NetBird management writes. Never expose this');
                console.warn('!! instance beyond localhost. Set OIDC_* + BASE_URL to enable login.');
                console.warn('!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!');
            }
        });
        server.on('upgrade', handleRemoteUpgrade);
        installShutdown(server);
        // Try for the leader lock; the jobs above start running once this instance leads.
        _leader.start();
    } catch (err) {
        console.error('Failed to start server:', err.message);
        process.exit(1);
    }
}

// Tests load the app without starting it (no database, schedulers or listener).
if (require.main === module) start();

module.exports = { app, getViewer, handleRemoteUpgrade };

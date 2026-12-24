// NetBird Management API client + its in-memory caches, extracted verbatim from db.js. This owns
// the API connection config, the raw authenticated callers (netbirdGet/netbirdPost/netbirdReq),
// the read-only guard, and the pure caches whose refresh only calls netbirdGet (groups, policies,
// the group ref-map, usage datasets, reverse-proxy status, and the EDR-bypassed peer set).
//
// The DB-backed pieces that consume this client - ensurePeersFresh/ensureUsersFresh/upsertPeers,
// anomaly + domain code - stay in db.js and use the imported client + caches. Dependencies are
// one-way (db.js -> lib/netbird.js -> lib/core.js + lib/http.js; never the reverse, no cycle).

const https = require('https');
const http = require('http');
const { AsyncLocalStorage } = require('async_hooks');
const { pool, setSetting } = require('./core');
const { noteNetbirdOk, httpJson } = require('./http');
const { nbListBody } = require('./pure');

// ─── MSP tenant context ───
// A request handled inside runWithTenant() transparently targets that tenant: the three low-level
// callers below use its credentials, and every cache in this module switches to a short-TTL
// per-tenant slot so tenant data NEVER mixes with the main account's caches. Scheduler jobs run
// outside any context → always the main account.
const _tenantAls = new AsyncLocalStorage();
function runWithTenant(accountId, fn, opts) {
    return _tenantAls.run({ account: String(accountId), authToken: (opts && opts.authToken) || '' }, fn);
}
function currentTenantAccount() { const s = _tenantAls.getStore(); return (s && s.account) || ''; }

// Per-tenant API tokens (PATs created INSIDE the tenant account), the only credentials of a
// tenant's routine calls. Loaded from app_settings on boot.
const _tenantTokens = new Map(); // tenant/account id → PAT
// The MSP PROVISIONING token: a USER token (an MSP admin in the tenants' permission groups)
// used ONLY to create each tenant's own service user + token - never for routine calls.
const _mspProv = { token: '' };
function getMspProvisioningToken() { return _mspProv.token; }
function setMspProvisioningTokenInMemory(token) { _mspProv.token = String(token || ''); }
async function loadTenantTokens({ strict = false } = {}) {
    try {
        const r = await pool.query(`SELECT key, value FROM app_settings WHERE key LIKE 'msp_tenant_token:%' OR key = 'msp_provisioning_token'`);
        _tenantTokens.clear();
        _mspProv.token = '';
        for (const row of r.rows) {
            if (row.key === 'msp_provisioning_token') { _mspProv.token = row.value || ''; continue; }
            const id = row.key.slice('msp_tenant_token:'.length);
            if (id && row.value) _tenantTokens.set(id, row.value);
        }
    } catch (e) {
        if (strict && !(e instanceof SyntaxError)) throw e;
        console.error('[MSP] tenant token load error:', e.message);
    }
}
function setTenantTokenInMemory(id, token) {
    if (token) _tenantTokens.set(id, token);
    else _tenantTokens.delete(id);
}
function hasTenantToken(id) { return _tenantTokens.has(String(id)); }
function contextCredentials() {
    const { account = '', authToken = '' } = _tenantAls.getStore() || {};
    return {
        account, base: _nbApi.url, mainToken: _nbApi.token,
        token: authToken || (account ? _tenantTokens.get(account) || '' : _nbApi.token),
        switched: !!(account && authToken),
    };
}
function contextUrl(cred, apiPath) {
    const url = new URL(apiPath, cred.base);
    if (cred.switched) url.searchParams.set('account', cred.account);
    return url;
}

const _tenantTokenChecks = new Map();
async function readAccountId(cred) {
    const url = contextUrl(cred, '/api/accounts');
    const headers = { 'Authorization': `Token ${cred.token}`, 'Accept': 'application/json' };
    const r = await netbirdWriteOnce(url.protocol === 'https:' ? https : http, url, 'GET', headers, null).catch((e) => {
        if (e.code === 'ERR_INVALID_CHAR') return { status: 401 };
        throw e;
    });
    const list = r.status >= 200 && r.status < 300 ? r.value.body : null;
    return { status: r.status, retryAfter: r.retryAfter, id: (Array.isArray(list) && list[0] && String(list[0].id || '')) || '' };
}
const REFUSED = Object.freeze({ otherAccount: 'other-account', tokenRejected: 'token-rejected', mainTokenRejected: 'main-token-rejected' });
const isRejected = (status) => status === 401 || status === 403;
async function compareAccounts(cred) {
    const main = await readAccountId({ ...cred, token: cred.mainToken, switched: false });
    if (!main.id) return { ...main, ok: false, reason: isRejected(main.status) ? REFUSED.mainTokenRejected : '' };
    const here = await readAccountId(cred);
    if (!here.id) return { ...here, ok: false, reason: isRejected(here.status) ? REFUSED.tokenRejected : '' };
    const ok = here.id === cred.account && here.id !== main.id;
    return { ok, reason: ok ? '' : REFUSED.otherAccount };
}
async function checkTenantAccount(cred) {
    if (!cred.token) return { ok: false };
    if (cred.switched) return compareAccounts(cred);
    const by = JSON.stringify([cred.base, cred.mainToken, cred.token]);
    const known = _tenantTokenChecks.get(cred.account);
    if (known && known.by === by) return known.result;
    const result = await compareAccounts(cred);
    if (result.ok || result.reason === REFUSED.otherAccount) _tenantTokenChecks.set(cred.account, { by, result });
    if (result.reason === REFUSED.otherAccount) console.warn('[MSP] tenant %s: its API token belongs to another account - the call was not sent', cred.account);
    return result;
}
const REPLACE_TOKEN = 'An administrator can replace it in Tenant API Access on the Tenants page.';
function refusalOf(cred, { reason }) {
    if (cred.switched) return "NetBird did not confirm that the MSP Provisioning Token works in this tenant, so nothing was sent. Its user must be in one of the tenant's permission groups.";
    if (!cred.token) return 'This tenant has no API token, so nothing was sent. An administrator can create one in Tenant API Access on the Tenants page.';
    if (reason === REFUSED.otherAccount) return `The API token saved for this tenant belongs to another account, so nothing was sent. ${REPLACE_TOKEN}`;
    if (reason === REFUSED.tokenRejected) return `NetBird did not accept the API token saved for this tenant, so nothing was sent. ${REPLACE_TOKEN}`;
    return 'NetBird did not confirm that the API token of this tenant belongs to it, so nothing was sent. Try again. If this continues, an administrator can check the connection in Settings - NetBird API and replace the token in Tenant API Access on the Tenants page.';
}
function sendChecked(cred, method, label, attempt, from429, refused, check = checkTenantAccount) {
    const checked = async () => {
        const c = await check(cred);
        if (c.ok) return attempt();
        if (c.status === 429) return { status: 429, retryAfter: c.retryAfter, value: from429(nb429Answer()) };
        return { status: 502, value: refused(refusalOf(cred, c), c) };
    };
    return withNbRateLimitRetry(label, nbWaitFor(method), cred.account ? checked : attempt, from429);
}
const SAVED_TOKEN_KEPT = 'Any token already saved for this tenant was not changed.';
const saveRefusal = (status, what, next) => ({ status, error: `${what}, so it was not saved. ${SAVED_TOKEN_KEPT} ${next}` });
function saveRefusalOf({ reason } = {}) {
    if (reason === REFUSED.otherAccount) return saveRefusal(400, 'This token belongs to another account', 'Create a token inside this tenant and save it here.');
    if (reason === REFUSED.tokenRejected) return saveRefusal(400, 'NetBird did not accept this token', 'Check that you copied all of it, that it has not expired and that its user is an admin in this tenant.');
    if (reason === REFUSED.mainTokenRejected) return saveRefusal(502, 'This token could not be checked, because NetBird did not accept the main API token', 'Check the connection in Settings - NetBird API.');
    return saveRefusal(502, 'This token could not be checked with NetBird', 'Try again.');
}
function tenantTokenRefusal(tenantId, token) {
    if (!netbirdApiConfigured()) return Promise.resolve(saveRefusal(502, 'This token could not be checked, because the NetBird API is not connected', 'Set the connection in Settings - NetBird API.'));
    const cred = { account: tenantId, base: _nbApi.url, mainToken: _nbApi.token, token, switched: false };
    return sendChecked(cred, 'GET', 'tenant token check', async () => ({ status: 200, value: null }), () => saveRefusalOf(), (_, c) => saveRefusalOf(c), compareAccounts);
}
function tenantAccessError(tenantId) {
    if (!netbirdApiConfigured()) return Promise.resolve('The NetBird API is not connected');
    return runWithTenant(tenantId, () => {
        const cred = contextCredentials();
        return sendChecked(cred, 'GET', 'account check', async () => ({ status: 200, value: '' }), () => refusalOf(cred, {}), (error) => error);
    });
}
// Per-tenant cache slots (groups/policies/gref/usage), 60s TTL - tenant admin views are
// low-traffic, and short freshness beats cross-tenant staleness.
const TENANT_TTL_MS = 60 * 1000;
const _tenantStore = new Map(); // account id → { groupsMap, groupsAt, ... }
function tenantSlot() {
    const acct = currentTenantAccount();
    let s = _tenantStore.get(acct);
    if (!s) {
        if (_tenantStore.size > 50) _tenantStore.clear(); // runaway backstop
        s = {};
        _tenantStore.set(acct, s);
    }
    return s;
}

// ─── NetBird Management API connection (configured in-app, env as fallback) ───
// Cached in memory so the many API helpers stay synchronous; DB settings override
// the NETBIRD_API_URL / NETBIRD_API_TOKEN env vars when present.
// Values set via env are authoritative and locked (can't be edited in the app); the
// DB-backed values are only used for fields env doesn't define.
const _nbEnv = { url: process.env['NETBIRD_API_URL'] || '', token: process.env['NETBIRD_API_TOKEN'] || '' };
const _nbApi = { url: _nbEnv.url, token: _nbEnv.token };

async function loadNbApi({ strict = false } = {}) {
    try {
        const r = await pool.query("SELECT key, value FROM app_settings WHERE key IN ('netbird_api_url', 'netbird_api_token')");
        const m = {};
        for (const row of r.rows) m[row.key] = row.value;
        // A value cleared in the database clears it here too (a reload must match the stored state).
        if (!_nbEnv.url) _nbApi.url = m.netbird_api_url || '';
        if (!_nbEnv.token) _nbApi.token = m.netbird_api_token || '';
    } catch (e) {
        if (strict && !(e instanceof SyntaxError)) throw e;
        console.error('[NetBird API] config load error:', e.message);
    }
}

// Read-safe config for the UI - never exposes the token; flags env-locked fields.
function getNbApiConfig() {
    return { url: _nbApi.url || '', hasToken: !!_nbApi.token, urlFromEnv: !!_nbEnv.url, tokenFromEnv: !!_nbEnv.token };
}

// Persist + apply new connection settings. Env-managed fields are immutable; an
// empty/omitted token keeps the existing one.
async function setNbApiConfig({ url, token }) {
    if (url !== undefined && !_nbEnv.url) {
        _nbApi.url = String(url || '').trim();
        await setSetting('netbird_api_url', _nbApi.url);
    }
    if (token !== undefined && String(token).trim() !== '' && !_nbEnv.token) {
        _nbApi.token = String(token).trim();
        await setSetting('netbird_api_token', _nbApi.token);
    }
    // Force the caches that depend on the API to refresh on next use.
    resetNbCaches();
    return getNbApiConfig();
}

// Bust one or more NetBird-derived in-memory caches so the next read re-pulls fresh from the
// Management API. Names: 'groups' | 'policies' | 'gref' | 'usage'. db.js call sites (which used to
// zero these timestamps by hand before the state moved here) pass exactly the caches they reset.
function bustNbCaches(...names) {
    for (const n of names) {
        if (n === 'groups') _groupsAt = 0;
        else if (n === 'policies') _policiesAt = 0;
        else if (n === 'gref') _grefAt = 0;
        else if (n === 'usage') invalidateUsage();
    }
}

// db.js registers a hook here to also drop its own peers/users caches (which stay in db.js) so
// resetNbCaches keeps its original full-reset behavior without netbird.js depending on db.js.
let _extraCacheReset = () => { };
function setCacheResetHook(fn) { if (typeof fn === 'function') _extraCacheReset = fn; }

// Drop every NetBird-derived in-memory cache so the next read re-pulls fresh from the
// Management API. Used by setNbApiConfig and the manual "Refresh" button. The registered hook
// also clears db.js's peers/users caches, matching the original resetNbCaches exactly.
function resetNbCaches() {
    bustNbCaches('gref', 'groups', 'policies', 'usage');
    bustReverseProxyCache(); // proxy status (auth/ACL badges) must not survive a manual refresh
    _extraCacheReset();
}

function netbirdApiConfigured() {
    return !!(_nbApi.url && _nbApi.token);
}

// Authenticated POST to the NetBird API → { status, body, raw }
// Global read-only guard. With NETBIRD_READONLY set, the app never writes to the NetBird
// Management API - every create/update/delete is refused here, at the only two HTTP write
// choke points (netbirdPost / non-GET netbirdReq). Reads (netbirdGet) are unaffected. Lets a
// dev instance share a production NetBird tenant without ever provisioning into it.
// The 503 status makes all callers' `status >= 300` checks throw with this message, so a
// blocked write surfaces as a clear error instead of a silent no-op.
const NETBIRD_READONLY = ['true', '1', 'on', 'yes'].includes(String(process.env.NETBIRD_READONLY || '').toLowerCase());
function readOnlyResp() {
    return { status: 503, error: 'NetBird is in read-only mode (NETBIRD_READONLY=true)', raw: 'NetBird is in read-only mode (NETBIRD_READONLY=true)' };
}

// ─── NetBird API rate limiting (HTTP 429) ───
// NetBird answers "too many requests" (429) when a burst of calls exceeds its API rate limit - for
// example a bulk change that touches hundreds of resources one call at a time. A 429 means NetBird
// rejected the request without acting on it, so every method (GET, POST, PUT, DELETE) is safe to
// send again.
// - Each call is sent up to NB_429_MAX_ATTEMPTS times and waits at most its budget in total: a
//   read (GET) NB_429_READ_WAIT_MS, so a page never hangs on it; a write NB_429_WRITE_WAIT_MS.
// - The wait is NetBird's Retry-After (seconds or an HTTP date) when it sends one, otherwise
//   exponential backoff with jitter.
// - The wait is a pause shared by every call in this process (up to NB_429_MAX_PAUSE_MS): while
//   NetBird asks to wait, nothing is sent. A call that cannot wait out the rest of the pause within
//   its budget is not sent at all and ends at once with the 429.
// - When a limit is reached, the caller gets the 429 answer unchanged - the same result it got
//   before this retry existed, so every caller reports it as it always did. A background job fails
//   that run and does the rest on its next scheduled run.
// Timeouts, network errors and 5xx answers are NOT retried here.
const NB_429_MAX_ATTEMPTS = 5;
const NB_429_READ_WAIT_MS = 5 * 1000;
const NB_429_WRITE_WAIT_MS = 30 * 1000;
const NB_429_MAX_PAUSE_MS = 10 * 60 * 1000;
const NB_429_BACKOFF_BASE_MS = 1000;
// `now` is a monotonic clock for the pause, so a wall-clock change cannot stretch a wait;
// `wallNow` is the wall clock, needed only to read a Retry-After date.
const _nbTiming = {
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    now: () => performance.now(),
    wallNow: () => Date.now(),
};
let _nbPausedUntil = 0;
// Tests replace the clocks and the sleep, so no test waits for real time.
function _setNetbirdTimingForTests({ sleep, now, wallNow } = {}) {
    if (sleep) _nbTiming.sleep = sleep;
    if (now) _nbTiming.now = now;
    if (wallNow) _nbTiming.wallNow = wallNow;
    _nbPausedUntil = 0;
}

// Retry-After as milliseconds to wait from `wallNow`, or null when it is absent or unreadable
// (the caller then backs off as if there were none). Read: delay-seconds, or an HTTP-date in the
// IMF-fixdate form ("Sun, 06 Nov 1994 08:49:37 GMT", RFC 9110 section 5.6.7). The date must read
// back exactly, so an impossible date (Feb 30) is unreadable instead of rolling over. The obsolete
// RFC 850 and asctime forms are not read; they fall back to the backoff, which is always safe.
function parseRetryAfter(value, wallNow) {
    if (value === undefined || value === null) return null;
    const s = String(value).trim();
    if (/^\d+$/.test(s)) return Number(s) * 1000;
    if (!/^[A-Z][a-z]{2}, \d{2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} GMT$/.test(s)) return null;
    const at = Date.parse(s);
    if (!Number.isFinite(at) || new Date(at).toUTCString() !== s) return null;
    return Math.max(0, at - wallNow);
}
// Backoff before retry n (1-based): 1s, 2s, 4s, ... with "equal jitter" (half fixed, half random).
function nbBackoffMs(n) {
    const exp = NB_429_BACKOFF_BASE_MS * 2 ** (n - 1);
    return Math.round(exp / 2 + Math.random() * (exp / 2));
}

// NetBird's own "too many requests" answer, for a call that was never sent because of the pause.
// It is built fresh each time and never copied from another call's answer, which may belong to
// another account (MSP tenant).
const NB_429_RAW = '{"message":"too many requests","code":429}';
const nb429Answer = () => ({ body: JSON.parse(NB_429_RAW), raw: NB_429_RAW });

// Run `attempt` (one HTTP call that resolves { status, retryAfter, value })
// and send it again while NetBird answers 429, within the limits above. Resolves the final
// attempt's `value`; a call never sent because of the pause resolves `from429(nb429Answer())`.
const lostAfter429 = (v) => (v && typeof v === 'object' && v.status === 429 ? { ...v, answerLost: true } : v);
async function withNbRateLimitRetry(label, maxWaitMs, attempt, from429) {
    let waited = 0;
    let last = null; // this call's own last 429
    const giveUp = () => {
        console.error('[NetBird %s] rate limited (429), giving up after %d ms of waiting', label, Math.round(waited));
        return last ? last.value : from429(nb429Answer());
    };
    for (let n = 1; ; n++) {
        // Wait out the shared pause, and check it again after every sleep: another call may have
        // extended it meanwhile.
        for (let cool; (cool = _nbPausedUntil - _nbTiming.now()) > 0;) {
            if (cool > maxWaitMs - waited) return giveUp();
            const t0 = _nbTiming.now();
            await _nbTiming.sleep(cool);
            waited += _nbTiming.now() - t0; // the time that really passed (a timer can fire late)
        }
        if (last && waited > maxWaitMs) return giveUp(); // a late timer used up the budget
        const r = await attempt();
        // A retry that ends in a network error or timeout reports the 429 the call already got:
        // the caller sees the same failure as before this retry existed, never a status 0 that some
        // callers read as "done".
        if (r.status !== 429) return r.status === 0 && last ? lostAfter429(last.value) : r.value;
        last = r;
        const retryAfter = parseRetryAfter(r.retryAfter, _nbTiming.wallNow());
        const wait = retryAfter !== null ? retryAfter : nbBackoffMs(n);
        const now = _nbTiming.now();
        _nbPausedUntil = Math.max(_nbPausedUntil, now + Math.min(wait, NB_429_MAX_PAUSE_MS));
        const need = _nbPausedUntil - now; // may be longer than this answer's wait (another call's pause)
        if (n === NB_429_MAX_ATTEMPTS || need > maxWaitMs - waited) return giveUp();
        console.warn('[NetBird %s] rate limited (429), retry %d of %d in %d ms', label, n, NB_429_MAX_ATTEMPTS - 1, Math.round(need));
    }
}
const nbWaitFor = (method) => (String(method).toUpperCase() === 'GET' ? NB_429_READ_WAIT_MS : NB_429_WRITE_WAIT_MS);
const writeFrom429 = (a) => ({ status: 429, body: a.body, raw: a.raw });
const refusedWrite = (error) => ({ status: 502, error, raw: error, refused: true });


// Generic authenticated GET to the NetBird API → parsed JSON (array/object) or null
function netbirdGet(apiPath) {
    if (!netbirdApiConfigured()) return Promise.resolve(null);
    const cred = contextCredentials();
    const url = contextUrl(cred, apiPath);
    const transport = url.protocol === 'https:' ? https : http;
    return sendChecked(cred, 'GET', `GET ${apiPath}`, () => new Promise((resolve) => {
        const req = transport.get(url.toString(), {
            headers: { 'Authorization': `Token ${cred.token}`, 'Accept': 'application/json' },
            timeout: 10000,
        }, (res) => {
            let data = '';
            res.on('data', c => data += c);
            // The connection closed in the middle of the body: a network error, not an answer.
            res.on('error', (err) => { console.error('[NetBird GET %s] error:', apiPath, err.message); resolve({ status: 0, value: null }); });
            res.on('end', () => {
                const done = (value) => resolve({ status: res.statusCode, retryAfter: res.headers['retry-after'], value });
                try {
                    const j = JSON.parse(data);
                    if (res.statusCode >= 200 && res.statusCode < 300) noteNetbirdOk();
                    done(j);
                } catch (e) {
                    // A non-JSON body on a FAILED status is not a parse problem - e.g. a plain-text
                    // "404 page not found" on a route this API base doesn't serve. Log those by status
                    // (a 429 is logged by the retry instead).
                    if (res.statusCode >= 200 && res.statusCode < 300) console.error('[NetBird GET %s] parse error:', apiPath, e.message);
                    else if (res.statusCode !== 429) console.error('[NetBird GET %s] HTTP %s (non-JSON body)', apiPath, res.statusCode);
                    done(null);
                }
            });
        });
        req.on('error', (err) => { console.error('[NetBird GET %s] error:', apiPath, err.message); resolve({ status: 0, value: null }); });
        req.on('timeout', () => { console.error(`[NetBird GET ${apiPath}] timeout`); req.destroy(); resolve({ status: 0, value: null }); });
    }), (a) => a.body, () => null);
}

function netbirdWriteOnce(transport, url, method, headers, body) {
    return new Promise((resolve) => {
        const req = transport.request(url, { method, headers, timeout: 15000 }, (res) => {
            let d = '';
            res.setEncoding('utf8');
            res.on('data', c => d += c);
            res.on('error', e => resolve({ status: 0, value: { status: 0, error: e.message } }));
            res.on('end', () => {
                let j = null; try { j = JSON.parse(d); } catch (e) { }
                if (res.statusCode >= 200 && res.statusCode < 300) noteNetbirdOk();
                resolve({ status: res.statusCode, retryAfter: res.headers['retry-after'], value: { status: res.statusCode, body: j, raw: d } });
            });
        });
        req.on('error', e => resolve({ status: 0, value: { status: 0, error: e.message } }));
        req.on('timeout', () => { req.destroy(); resolve({ status: 0, value: { status: 0, error: 'timeout' } }); });
        if (body !== null) req.write(body);
        req.end();
    });
}

function netbirdPost(apiPath, bodyObj) {
    if (NETBIRD_READONLY) return Promise.resolve(readOnlyResp());
    if (!netbirdApiConfigured()) return Promise.resolve({ status: 0, error: 'NetBird API not configured' });
    const cred = contextCredentials();
    const url = contextUrl(cred, apiPath);
    const body = JSON.stringify(bodyObj);
    const transport = url.protocol === 'https:' ? https : http;
    const headers = {
        'Authorization': `Token ${cred.token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Content-Length': Buffer.byteLength(body),
    };
    return sendChecked(cred, 'POST', `POST ${apiPath}`, () => netbirdWriteOnce(transport, url, 'POST', headers, body), writeFrom429, refusedWrite);
}

// Authenticated PUT (thin wrapper over netbirdReq) - a named companion to netbirdPost for the
// update call sites (notifications channels, etc.); same read-only guard + result shape.
function netbirdPut(apiPath, bodyObj) { return netbirdReq('PUT', apiPath, bodyObj); }

// Authenticated PUT / DELETE to the NetBird API
function netbirdReq(method, apiPath, bodyObj) {
    if (NETBIRD_READONLY && String(method).toUpperCase() !== 'GET') return Promise.resolve(readOnlyResp());
    if (!netbirdApiConfigured()) return Promise.resolve({ status: 0, error: 'NetBird API not configured' });
    const cred = contextCredentials();
    const url = contextUrl(cred, apiPath);
    const body = bodyObj !== undefined ? JSON.stringify(bodyObj) : null;
    const transport = url.protocol === 'https:' ? https : http;
    const headers = { 'Authorization': `Token ${cred.token}`, 'Accept': 'application/json' };
    if (body !== null) { headers['Content-Type'] = 'application/json'; headers['Content-Length'] = Buffer.byteLength(body); }
    return sendChecked(cred, method, `${method} ${apiPath}`, () => netbirdWriteOnce(transport, url, method, headers, body), writeFrom429, refusedWrite);
}

// In-memory caches for groups (id→name) and policies (id→{name,enabled})
const NB_TTL_MS = 10 * 60 * 1000;
let _groupsMap = {}, _groupsAt = 0, _groupsRefreshing = null;
let _policiesMap = {}, _policiesAt = 0, _policiesRefreshing = null;

function ensureGroupsFresh() {
    if (!netbirdApiConfigured()) return Promise.resolve();
    // Tenant context: fill the tenant's own slot, never the main-account map.
    if (currentTenantAccount()) {
        const s = tenantSlot();
        if (s.groupsAt && Date.now() - s.groupsAt < TENANT_TTL_MS) return Promise.resolve();
        return (async () => {
            const groups = await netbirdGet('/api/groups');
            if (Array.isArray(groups)) {
                const m = {};
                for (const g of groups) if (g && g.id) m[g.id] = g.name || g.id;
                s.groupsMap = m; s.groupsAt = Date.now();
            }
        })().catch(e => console.error('[Groups] tenant refresh error:', e.message));
    }
    if (Date.now() - _groupsAt < NB_TTL_MS && Object.keys(_groupsMap).length) return Promise.resolve();
    if (_groupsRefreshing) return _groupsRefreshing;
    _groupsRefreshing = (async () => {
        const groups = await netbirdGet('/api/groups');
        if (Array.isArray(groups)) {
            const m = {};
            for (const g of groups) if (g && g.id) m[g.id] = g.name || g.id;
            _groupsMap = m; _groupsAt = Date.now();
        }
    })().catch(e => console.error('[Groups] refresh error:', e.message)).finally(() => { _groupsRefreshing = null; });
    return _groupsRefreshing;
}

function ensurePoliciesFresh() {
    if (!netbirdApiConfigured()) return Promise.resolve();
    // Tenant context: fill the tenant's own slot, never the main-account map.
    if (currentTenantAccount()) {
        const s = tenantSlot();
        if (s.policiesAt && Date.now() - s.policiesAt < TENANT_TTL_MS) return Promise.resolve();
        return (async () => {
            const pols = await netbirdGet('/api/policies');
            if (Array.isArray(pols)) { s.policiesMap = mapPolicies(pols); s.policiesAt = Date.now(); }
        })().catch(e => console.error('[Policies] tenant refresh error:', e.message));
    }
    if (Date.now() - _policiesAt < NB_TTL_MS && Object.keys(_policiesMap).length) return Promise.resolve();
    if (_policiesRefreshing) return _policiesRefreshing;
    _policiesRefreshing = (async () => {
        const pols = await netbirdGet('/api/policies');
        if (Array.isArray(pols)) { _policiesMap = mapPolicies(pols); _policiesAt = Date.now(); }
    })().catch(e => console.error('[Policies] refresh error:', e.message)).finally(() => { _policiesRefreshing = null; });
    return _policiesRefreshing;
}

// Raw /api/policies list → the id-keyed cache shape (shared by main + tenant refreshes).
function mapPolicies(pols) {
    const m = {};
    for (const p of pols) {
        if (!p || !p.id) continue;
        m[p.id] = {
            name: p.name || p.id,
            enabled: !!p.enabled,
            description: p.description || '',
            rules: (Array.isArray(p.rules) ? p.rules : []).map(rule => ({
                action: rule.action || 'accept',
                protocol: rule.protocol || 'all',
                ports: Array.isArray(rule.ports) ? rule.ports : [],
                bidirectional: !!rule.bidirectional,
                enabled: rule.enabled !== false,
                sources: Array.isArray(rule.sources) ? rule.sources.map(s => (s && s.name) ? s.name : s).filter(Boolean) : [],
                destinations: Array.isArray(rule.destinations) ? rule.destinations.map(s => (s && s.name) ? s.name : s).filter(Boolean) : [],
            })),
        };
    }
    return m;
}

// Live views of the id-keyed maps for db.js read sites. The maps are reassigned on every refresh,
// so callers must go through these getters rather than capture a binding that goes stale.
function getGroupsMap() { return currentTenantAccount() ? (tenantSlot().groupsMap || {}) : _groupsMap; }
function getPoliciesMap() { return currentTenantAccount() ? (tenantSlot().policiesMap || {}) : _policiesMap; }

// Cached map id → { id, name, peers_count, resources_count } for resolving policy
// source/destination groups (so the UI can link to each group + show its counts).
let _grefMap = {}, _grefAt = 0, _grefRefreshing = null;
function mapGroupRefs(groups) {
    const m = {};
    if (Array.isArray(groups)) for (const g of groups) {
        if (!g || !g.id) continue;
        const peers = Array.isArray(g.peers) ? g.peers.length : (g.peers_count || 0);
        const resources = Array.isArray(g.resources) ? g.resources.length : (g.resources_count || 0);
        m[g.id] = { id: g.id, name: g.name || g.id, peers_count: peers, resources_count: resources };
    }
    return m;
}
function getGroupRefMap() {
    if (!netbirdApiConfigured()) return Promise.resolve({});
    // Tenant context: per-tenant slot, never the main-account map.
    if (currentTenantAccount()) {
        const s = tenantSlot();
        if (s.grefMap && Date.now() - (s.grefAt || 0) < TENANT_TTL_MS) return Promise.resolve(s.grefMap);
        return (async () => {
            const groups = await netbirdGet('/api/groups');
            s.grefMap = mapGroupRefs(groups); s.grefAt = Date.now();
            return s.grefMap;
        })().catch(e => { console.error('[Groups] tenant ref-map error:', e.message); return s.grefMap || {}; });
    }
    if (Object.keys(_grefMap).length && Date.now() - _grefAt < NB_TTL_MS) return Promise.resolve(_grefMap);
    if (_grefRefreshing) return _grefRefreshing;
    _grefRefreshing = (async () => {
        const groups = await netbirdGet('/api/groups');
        _grefMap = mapGroupRefs(groups); _grefAt = Date.now();
        return _grefMap;
    })().catch(e => { console.error('[Groups] ref-map error:', e.message); return _grefMap; }).finally(() => { _grefRefreshing = null; });
    return _grefRefreshing;
}

// ─── Group usage (policies / routes / DNS / setup-keys / resources) ───
// NetBird has no per-group usage endpoint, so the dashboard cross-references the
// global lists. We do the same and cache the datasets briefly (admin pages reload
// often). Each list degrades to [] when its endpoint is missing/unavailable.
// One cache per account (the main account, and each tenant in its slot). Each has a generation:
// invalidateUsage() raises it, and a read that started before that never stores its result, so a
// write is never hidden by an older read that finishes after it. Within one generation only one
// read runs at a time (callers join it).
const USAGE_TTL_MS = 60 * 1000;
const newUsageState = () => ({ at: 0, data: null, refreshing: null, gen: 0 });
const _usage = newUsageState();
function usageState() {
    if (!currentTenantAccount()) return _usage;
    const s = tenantSlot();
    if (!s.usageState) s.usageState = newUsageState();
    return s.usageState;
}
// Drop the CURRENT account's usage datasets (after a write to that account): the next read fetches
// anew, and no read that is already running can store its result or be joined.
function invalidateUsage() {
    const st = usageState();
    st.gen++;
    st.at = 0;
    st.refreshing = null;
}

function emptyUsage() {
    return { policies: [], routes: [], nameservers: [], zones: [], setupKeys: [], resources: [], networks: [] };
}

async function fetchUsageData() {
    const [policies, routes, nameservers, zones, setupKeys, resources, networks] = await Promise.all([
        netbirdGet('/api/policies'),
        netbirdGet('/api/routes'),
        netbirdGet('/api/dns/nameservers'),
        netbirdGet('/api/dns/zones'),
        netbirdGet('/api/setup-keys'),
        netbirdGet('/api/networks/resources'),
        netbirdGet('/api/networks'),
    ]);
    const arr = v => (Array.isArray(v) ? v : []);
    return {
        policies: arr(policies), routes: arr(routes), nameservers: arr(nameservers),
        zones: arr(zones), setupKeys: arr(setupKeys), resources: arr(resources), networks: arr(networks),
    };
}

// One read of the datasets for the account state `st`; it stores its result only while no
// invalidation came after it started.
function readUsage(st) {
    const gen = st.gen;
    return fetchUsageData().then(d => {
        if (gen === st.gen) {
            st.data = d; st.at = Date.now();
        }
        return d;
    });
}

// Cached usage datasets of the current account (main, or the tenant's own slot); coalesces
// concurrent callers into one refresh.
// { strict: true }: only { resources, routes }, read fresh for the current account. It never joins a
// read already running, never answers from the cache and never stores anything in it; it rejects
// unless both answers were a 2xx with a list (a failed status can carry a JSON body too).
async function readInventoryStrict() {
    const [resources, routes] = await Promise.all(['/api/networks/resources', '/api/routes'].map(p => netbirdReq('GET', p)));
    const ok = (r) => !!r && r.status >= 200 && r.status < 300 && Array.isArray(r.body);
    if (!ok(resources) || !ok(routes)) throw new Error("Couldn't read the resources and routes from NetBird");
    return { resources: resources.body, routes: routes.body };
}
function getUsageData({ strict = false } = {}) {
    if (!netbirdApiConfigured()) return strict ? Promise.reject(new Error('The NetBird API is not connected')) : Promise.resolve(emptyUsage());
    if (strict) return readInventoryStrict();
    const tenant = !!currentTenantAccount();
    const st = usageState();
    if (st.data && Date.now() - st.at < (tenant ? TENANT_TTL_MS : USAGE_TTL_MS)) return Promise.resolve(st.data);
    if (st.refreshing) return st.refreshing;
    const p = readUsage(st)
        .catch(e => { console.error(tenant ? '[Groups] tenant usage fetch error:' : '[Groups] usage fetch error:', e.message); return st.data || emptyUsage(); })
        .finally(() => { if (st.refreshing === p) st.refreshing = null; });
    st.refreshing = p;
    return p;
}

// One direct GET to the main account's NetBird API: no retry, no shared rate-limit pause, no tenant
// switch, no cache, and it does not count as the "last good NetBird answer". Used by the service
// status probe. Without opts.auth it sends no token at all (a reachability check). The URL and the
// token are read in one step. → { status, body } or { status: 0 }.
function nbDirectGet(apiPath, { auth = false, timeoutMs = 4000 } = {}) {
    const { url: base, token } = _nbApi;
    if (!base || (auth && !token)) return Promise.resolve({ status: 0, error: 'The NetBird API is not connected' });
    let url;
    try { url = new URL(apiPath, base).toString(); } catch { return Promise.resolve({ status: 0, error: 'Invalid URL' }); }
    return httpJson('GET', url, {
        headers: auth ? { Authorization: `Token ${token}` } : {},
        timeoutMs, deadlineMs: timeoutMs, maxBytes: 1024 * 1024, noteOk: false,
    });
}

const RPROXY_TTL_MS = 60_000;
const RPROXY_READ_ERROR_TTL_MS = 15_000;
let _rproxy = { at: 0, data: null };
function bustReverseProxyCache() {
    if (currentTenantAccount()) {
        const s = tenantSlot();
        s.rproxy = null; s.rproxyAt = 0;
        return;
    }
    _rproxy = { at: 0, data: null };
}
function cachedReverseProxyStatus() {
    const slot = currentTenantAccount() ? tenantSlot() : null;
    const data = slot ? slot.rproxy : _rproxy.data;
    const at = slot ? slot.rproxyAt || 0 : _rproxy.at;
    if (!data) return null;
    const ttl = data.readError ? RPROXY_READ_ERROR_TTL_MS : slot ? TENANT_TTL_MS : RPROXY_TTL_MS;
    return Date.now() - at < ttl ? data : null;
}
function storeReverseProxyStatus(data) {
    if (currentTenantAccount()) {
        const s = tenantSlot();
        s.rproxy = data; s.rproxyAt = Date.now();
    } else {
        _rproxy = { at: Date.now(), data };
    }
    return data;
}
const isSingleAddressCidr = (a) => /^[^:/]+\/32$/.test(a) || /^[^/]*:[^/]*\/128$/.test(a);
const clustersUnsupported = (r) => !!r && (r.status === 404 || (r.body === null && nbListBody(r) !== null));
const confirmedClusters = (r) => (r && r.status >= 200 && r.status < 300 && Array.isArray(r.body) ? r.body : null);
const confirmedServices = (r) => (r && r.status === 404 ? [] : nbListBody(r));

function shapeProxyService(s, gname, resById) {
    const auth = s.auth || {};
    const ar = s.access_restrictions || {};
    const targets = Array.isArray(s.targets) ? s.targets : [];
    const authMethods = [];
    if (s.private) authMethods.push({ kind: 'netbird', label: 'NetBird-Only Access', groups: (Array.isArray(s.access_groups) ? s.access_groups : []).map(gname) });
    if (auth.bearer_auth && auth.bearer_auth.enabled) authMethods.push({ kind: 'sso', label: 'SSO (Single Sign On)', groups: (Array.isArray(auth.bearer_auth.distribution_groups) ? auth.bearer_auth.distribution_groups : []).map(gname) });
    if (auth.password_auth && auth.password_auth.enabled) authMethods.push({ kind: 'password', label: 'Password' });
    if (auth.pin_auth && auth.pin_auth.enabled) authMethods.push({ kind: 'pin', label: 'PIN Code' });
    if (auth.link_auth && auth.link_auth.enabled) authMethods.push({ kind: 'link', label: 'Magic Link' });
    const headerCount = (Array.isArray(auth.header_auths) ? auth.header_auths : []).filter(h => h && h.enabled).length;
    if (headerCount) authMethods.push({ kind: 'headers', label: 'HTTP Headers', headers: headerCount });
    const aclRules = [];
    const cidrLabel = (arr, prefix) => {
        const hosts = arr.filter(isSingleAddressCidr), cidrs = arr.filter(a => !isSingleAddressCidr(a));
        if (hosts.length) aclRules.push({ label: `${prefix} IP${hosts.length === 1 ? '' : 's'}`, allow: prefix === 'Allowed', value: hosts.map(a => String(a).replace(/\/(32|128)$/, '')).join(', ') });
        if (cidrs.length) aclRules.push({ label: `${prefix} CIDR${cidrs.length === 1 ? '' : 's'}`, allow: prefix === 'Allowed', value: cidrs.join(', ') });
    };
    if (Array.isArray(ar.allowed_countries) && ar.allowed_countries.length) aclRules.push({ label: 'Allowed Countries', allow: true, value: ar.allowed_countries.join(', ') });
    if (Array.isArray(ar.blocked_countries) && ar.blocked_countries.length) aclRules.push({ label: 'Blocked Countries', allow: false, value: ar.blocked_countries.join(', ') });
    cidrLabel(Array.isArray(ar.allowed_cidrs) ? ar.allowed_cidrs : [], 'Allowed');
    cidrLabel(Array.isArray(ar.blocked_cidrs) ? ar.blocked_cidrs : [], 'Blocked');
    if (ar.crowdsec_mode && ar.crowdsec_mode !== 'off') aclRules.push({ label: 'CrowdSec', allow: true, value: ar.crowdsec_mode === 'enforce' ? 'Enforce' : 'Observe' });
    return {
        id: s.id, name: s.name || s.domain || s.id,
        domain: s.domain || '',
        enabled: s.enabled !== false,
        status: (s.meta && s.meta.status) || '',
        cluster: s.proxy_cluster || '',
        mode: s.mode || '',
        listenPort: s.listen_port || 0,
        targets: targets.length,
        targetsDetail: targets.map(t => {
            if (!t) return null;
            const res = t.target_id ? resById.get(t.target_id) : null;
            const port = Number(t.port) || 0;
            const proto = String(t.protocol || 'http').toLowerCase();
            const dest = t.destination || `${proto}://${t.host || ''}${port && port !== 80 && port !== 443 ? ':' + port : ''}`;
            return {
                name: (res && res.name) || t.host || dest,
                sub: (res && res.address) || '',
                path: t.path || '/',
                destination: dest,
                enabled: t.enabled !== false,
                ...(t.access_action && t.access_action !== 'inherit' ? { accessAction: t.access_action } : {}),
            };
        }).filter(Boolean),
        targetList: targets.map(t => t && (t.destination || [t.host, t.port].filter(Boolean).join(':'))).filter(Boolean),
        authMethods, aclRules,
        authCount: authMethods.length,
        aclCount: ['allowed_cidrs', 'blocked_cidrs', 'allowed_countries', 'blocked_countries'].reduce((n, k) => n + (Array.isArray(ar[k]) ? ar[k].length : 0), 0)
            + ((ar.crowdsec_mode && ar.crowdsec_mode !== 'off') ? 1 : 0),
    };
}

async function getReverseProxyStatus() {
    if (!netbirdApiConfigured()) return { available: false, clusters: [], services: [] };
    const cached = cachedReverseProxyStatus();
    if (cached) return cached;
    const [clustersAnswer, servicesAnswer] = await Promise.all([
        netbirdReq('GET', '/api/reverse-proxies/clusters'),
        netbirdReq('GET', '/api/reverse-proxies/services'),
    ]);
    if (clustersUnsupported(clustersAnswer)) return storeReverseProxyStatus({ available: false, clusters: [], services: [] });
    const clusters = confirmedClusters(clustersAnswer);
    const services = confirmedServices(servicesAnswer);
    const data = { available: true, ...(clusters && services ? {} : { readError: true }), clusters: [], services: [] };
    if (services && services.length) {
        const gmap = await getGroupRefMap().catch(() => ({}));
        const usage = await getUsageData().catch(() => ({ resources: [] }));
        const resById = new Map((usage.resources || []).map(r => [r.id, r]));
        const gname = id => (gmap[id] && gmap[id].name) || id;
        data.services = services.filter(Boolean).map(s => shapeProxyService(s, gname, resById));
    }
    if (clusters && services) {
        data.clusters = clusters.map(c => ({
            id: c.id || c.address,
            address: c.address || '',
            type: c.type || '',
            online: !!c.online,
            connectedProxies: c.connected_proxies || 0,
            private: !!c.private,
            supportsCustomPorts: !!c.supports_custom_ports,
            requireSubdomain: !!c.require_subdomain,
            supportsCrowdsec: !!c.supports_crowdsec,
            services: services.filter(s => s && s.proxy_cluster === c.address).length,
        }));
    }
    return storeReverseProxyStatus(data);
}

let _msp = { at: 0, data: null };
function bustMspCache() { _msp = { at: 0, data: null }; }
function mspStatusOf(r) {
    const status = (r && r.status) || 0;
    const raw = r && r.body;
    if (status >= 200 && status < 300 && raw && typeof raw === 'object' && !Array.isArray(raw)) {
        return raw.activated_at
            ? { available: true, name: raw.name || '', domain: raw.domain || '', status: raw.status || '' }
            : { available: false };
    }
    if (status === 403 || status === 404) return { available: false };
    throw new Error(`NetBird did not answer the MSP status (HTTP ${status})`);
}
async function readMspStatus() {
    return mspStatusOf(await netbirdReq('GET', '/api/integrations/msp'));
}
async function getMspStatus() {
    if (!netbirdApiConfigured()) return { available: false };
    if (_msp.data && Date.now() - _msp.at < 5 * 60_000) return _msp.data;
    const data = await readMspStatus();
    _msp = { at: Date.now(), data };
    return data;
}

// Peers with an active EDR compliance bypass. NetBird does NOT reflect this on the peer
// object itself - the official dashboard reads a separate endpoint (/api/peers/edr/bypassed,
// a list of { peer_id }). Refreshed together with the peers cache; unavailable endpoint
// (self-hosted / no EDR) → empty set, so nothing shows as bypassed.
let _bypassedPeerIds = new Set();
async function refreshBypassedPeers() {
    const list = await netbirdGet('/api/peers/edr/bypassed');
    _bypassedPeerIds = new Set(
        (Array.isArray(list) ? list : []).map(x => (x && (x.peer_id || x.id)) || (typeof x === 'string' ? x : '')).filter(Boolean),
    );
    return Array.isArray(list);
}
function peerIsBypassed(peerId, raw) {
    return !!(raw && raw.force_approved) || _bypassedPeerIds.has(peerId);
}
// Count of bypassed peers, for the System Health page (the set itself is module-private).
function getBypassedPeerCount() { return _bypassedPeerIds.size; }

module.exports = {
    _nbApi,
    loadNbApi, getNbApiConfig, setNbApiConfig, netbirdApiConfigured,
    NETBIRD_READONLY, readOnlyResp,
    netbirdGet, netbirdPost, netbirdPut, netbirdReq,
    _setNetbirdTimingForTests,
    bustNbCaches, resetNbCaches, setCacheResetHook,
    ensureGroupsFresh, ensurePoliciesFresh, getGroupsMap, getPoliciesMap,
    getGroupRefMap, getUsageData, invalidateUsage, nbDirectGet, getReverseProxyStatus, bustReverseProxyCache,
    refreshBypassedPeers, peerIsBypassed, getBypassedPeerCount,
    runWithTenant, currentTenantAccount, readMspStatus, getMspStatus, bustMspCache,
    loadTenantTokens, setTenantTokenInMemory, hasTenantToken, tenantAccessError, tenantTokenRefusal,
    getMspProvisioningToken, setMspProvisioningTokenInMemory,
};

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const net = require('net');
const crypto = require('crypto');
const { pageLoad } = require('./helpers/page-load');

const CLIENT_SECRET = crypto.randomBytes(32).toString('hex');
const SESSION_SECRET = crypto.randomBytes(32).toString('hex');
const ACCESS_TOKEN = crypto.randomBytes(32).toString('hex');
const CLIENT_ID = 'test-client';
const listen = (server) => new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const b64url = (v) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');
const codes = new Map();
let ISSUER = '';
const issuer = http.createServer((req, res) => {
    const send = (body) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(body)); };
    if (req.url === '/.well-known/openid-configuration') {
        return send({
            issuer: ISSUER,
            authorization_endpoint: `${ISSUER}/authorize`,
            token_endpoint: `${ISSUER}/token`,
            jwks_uri: `${ISSUER}/jwks`,
            response_types_supported: ['code'],
            subject_types_supported: ['public'],
            id_token_signing_alg_values_supported: ['RS256'],
            code_challenge_methods_supported: ['S256'],
        });
    }
    if (req.url === '/jwks') return send({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' }] });
    if (req.url === '/token' && req.method === 'POST') {
        let body = '';
        req.on('data', (c) => { body += c; });
        req.on('end', () => {
            const claims = codes.get(new URLSearchParams(body).get('code'));
            if (!claims) { res.statusCode = 400; return send({ error: 'invalid_grant' }); }
            const input = `${b64url({ alg: 'RS256', kid: 'k1', typ: 'JWT' })}.${b64url(claims)}`;
            const idToken = `${input}.${crypto.sign('RSA-SHA256', Buffer.from(input), privateKey).toString('base64url')}`;
            send({ access_token: ACCESS_TOKEN, token_type: 'Bearer', expires_in: 3600, id_token: idToken });
        });
        return;
    }
    res.statusCode = 404;
    res.end();
});

const deadDb = net.createServer((socket) => socket.destroy());
const appServer = http.createServer();
let BASE = '';
const origError = console.error;

const USERS = {
    'oid-direct': { perms: ['peers.all'] },
    'oid-suffix': { perms: ['peers.all'] },
    'oid-by-id': { userId: 'nb-user-by-id', perms: ['peers.all'] },
    'oid-stranger': { perms: ['peers.all'] },
    'oid-plain': {},
    'oid-admin': { role: 'admin' },
};
const PEERS = [
    { id: 'p-direct', name: 'direct', user_id: 'oid-direct' },
    { id: 'p-suffix', name: 'suffix', user_id: 'azure|oid-suffix' },
    { id: 'p-by-id', name: 'by-id', user_id: 'nb-user-by-id' },
    { id: 'p-plain', name: 'plain', user_id: 'oid-plain' },
    { id: 'p-server', name: 'server', user_id: '' },
];
const ownedBy = (oid) => (p) => p.user_id === oid || p.user_id.endsWith('|' + oid);

before(async () => {
    ISSUER = `http://127.0.0.1:${await listen(issuer)}`;
    const dbPort = await listen(deadDb);
    BASE = `http://127.0.0.1:${await listen(appServer)}`;
    Object.assign(process.env, {
        OIDC_ISSUER_BASE_URL: ISSUER,
        OIDC_CLIENT_ID: CLIENT_ID,
        OIDC_CLIENT_SECRET: CLIENT_SECRET,
        BASE_URL: BASE,
        SESSION_SECRET,
        TRUST_PROXY: '',
        WEBHOOK_AUTH_TOKEN: '',
        DB_HOST: '127.0.0.1',
        DB_PORT: String(dbPort),
        NETBIRD_API_URL: '',
        NETBIRD_API_TOKEN: '',
    });
    console.error = () => { };
    const db = require('../db');
    Object.assign(db, {
        ensureUsersFresh: async () => { },
        ensurePeersFresh: async () => { },
        resolveViewer: async (oid) => (USERS[oid] ? { user_id: USERS[oid].userId || oid, role: USERS[oid].role || 'user', name: oid, email: `${oid}@example.com`, auto_groups: [] } : null),
        fetchUserGroups: async () => [],
        getUserPeerGroupIds: async () => [],
        getApproverGroupIds: () => [],
        isActiveDelegate: async () => false,
        resolveFeaturePerms: ({ isAdmin, oid } = {}) => (isAdmin
            ? { 'peers.all': true }
            : Object.fromEntries(((USERS[oid] && USERS[oid].perms) || []).map((p) => [p, true]))),
        getAllPeers: async (viewerOid) => PEERS.filter((p) => !viewerOid || ownedBy(viewerOid)(p)).map((p) => ({ ...p })),
        getPeerDetail: async (id) => { const p = PEERS.find((x) => x.id === id); return p ? { ...p } : null; },
        revokeBypassByHuman: async () => false,
        recordAudit: async () => { },
    });
    appServer.on('request', require('../server').app);
});

after(async () => {
    console.error = origError;
    for (const s of [appServer, issuer, deadDb]) {
        s.closeAllConnections?.();
        await new Promise((r) => s.close(r));
    }
});

const cookiesOf = (res) => res.headers.getSetCookie().map((c) => c.split(';')[0]).filter((c) => !c.endsWith('=')).join('; ');
const sessions = new Map();

async function signIn(sub) {
    if (sessions.has(sub)) return sessions.get(sub);
    const start = await pageLoad(`${BASE}/login`, { headers: { 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'document', accept: 'text/html' } });
    const authorize = new URL(start.headers.get('location'));
    const code = crypto.randomUUID();
    const now = Math.floor(Date.now() / 1000);
    codes.set(code, {
        iss: ISSUER, aud: CLIENT_ID, sub, email: `${sub}@example.com`, name: sub,
        nonce: authorize.searchParams.get('nonce'), iat: now, exp: now + 3600,
    });
    const cb = await fetch(`${BASE}/callback?code=${code}&state=${encodeURIComponent(authorize.searchParams.get('state'))}`, {
        headers: { accept: 'text/html', cookie: cookiesOf(start) },
        redirect: 'manual',
    });
    assert.equal(cb.status, 302, 'callback completes the login');
    const cookie = cookiesOf(cb);
    sessions.set(sub, cookie);
    return cookie;
}

async function call(sub, method, path) {
    const res = await fetch(BASE + path, {
        method,
        headers: { accept: 'application/json', 'content-type': 'application/json', cookie: await signIn(sub) },
        body: method === 'POST' ? '{}' : undefined,
        redirect: 'manual',
    });
    const text = await res.text();
    return { status: res.status, text, json: () => JSON.parse(text) };
}

async function ownershipOf(sub) {
    const list = await call(sub, 'GET', '/api/peers');
    assert.equal(list.status, 200, list.text);
    const rows = list.json();
    const result = {};
    for (const row of rows) {
        assert.equal(typeof row.viewer_owns, 'boolean', `${sub} list ${row.id}`);
        const detail = await call(sub, 'GET', `/api/peers/${row.id}`);
        assert.equal(detail.status, 200, detail.text);
        assert.equal(detail.json().viewer_owns, row.viewer_owns, `${sub} detail and list agree on ${row.id}`);
        result[row.id] = row.viewer_owns;
    }
    return result;
}

test('viewer_owns marks the device whose owner matches the viewer by oid, by provider|oid, or by NetBird user id', async () => {
    assert.deepEqual(await ownershipOf('oid-direct'), { 'p-direct': true, 'p-suffix': false, 'p-by-id': false, 'p-plain': false, 'p-server': false });
    assert.deepEqual(await ownershipOf('oid-suffix'), { 'p-direct': false, 'p-suffix': true, 'p-by-id': false, 'p-plain': false, 'p-server': false });
    assert.deepEqual(await ownershipOf('oid-by-id'), { 'p-direct': false, 'p-suffix': false, 'p-by-id': true, 'p-plain': false, 'p-server': false });
    assert.deepEqual(await ownershipOf('oid-stranger'), { 'p-direct': false, 'p-suffix': false, 'p-by-id': false, 'p-plain': false, 'p-server': false });
});

test('for a non-admin, viewer_owns is exactly when Revoke Bypass is allowed', async () => {
    for (const sub of ['oid-direct', 'oid-suffix', 'oid-by-id', 'oid-stranger', 'oid-plain']) {
        const list = (await call(sub, 'GET', '/api/peers')).json();
        for (const row of list) {
            const r = await call(sub, 'POST', `/api/peers/${row.id}/revoke-bypass`);
            assert.equal(r.status === 200, row.viewer_owns, `${sub} revoke ${row.id}: ${r.status} ${r.text}`);
            if (!row.viewer_owns) assert.equal(r.status, 403, `${sub} revoke ${row.id}`);
        }
    }
});

test('a user without View All Peers lists only their own devices, each marked as theirs', async () => {
    assert.deepEqual(await ownershipOf('oid-plain'), { 'p-plain': true });
});

test('an admin may revoke any bypass, but viewer_owns still reports ownership only', async () => {
    const owns = await ownershipOf('oid-admin');
    assert.ok(Object.values(owns).every((v) => v === false));
    const r = await call('oid-admin', 'POST', '/api/peers/p-direct/revoke-bypass');
    assert.equal(r.status, 200, r.text);
});

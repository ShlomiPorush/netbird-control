const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const { once, EventEmitter } = require('node:events');

const core = require('../lib/core');
const settings = {};
core.getSetting = async (k) => settings[k] || null;
core.setSetting = async (k, v) => { settings[k] = v; };
core.updateSetting = async (k, update) => { settings[k] = String(update(settings[k] ?? null)); return settings[k]; };
const holdTable = require('./helpers/hold-table').holdTable();
core.pool.query = async (sql, params) => holdTable.query(sql, params);

const nb = require('../lib/netbird');
nb.netbirdApiConfigured = () => true;
const snapshot = {
    '/api/users': [{ id: 'u1', auto_groups: ['g-staff'], is_blocked: false }, { id: 'u2', auto_groups: [], is_blocked: false }],
    '/api/peers': [{ id: 'p-gw', name: 'gw', groups: [{ id: 'g-gw' }], connected: true }, { id: 'p-r', name: 'r', groups: [], connected: true }],
    '/api/groups': [{ id: 'g-all', name: 'All' }, { id: 'g-gw', name: 'Browser Gateway' }, { id: 'g-gwt', name: 'Browser Gateway Targets' }, { id: 'g-staff', name: 'Staff' }, { id: 'g-srv', name: 'Servers' }],
    '/api/policies': [
        { id: 'pol-gw', name: 'Browser Gateway', enabled: true, rules: [{ enabled: true, action: 'accept', protocol: 'tcp', sources: [{ id: 'g-gw' }], destinations: [{ id: 'g-gwt' }] }] },
        { id: 'pol-staff', name: 'Staff', enabled: true, rules: [{ enabled: true, action: 'accept', protocol: 'tcp', ports: ['22', '3389'], sources: [{ id: 'g-staff' }], destinations: [{ id: 'g-srv' }] }] },
    ],
    '/api/networks/resources': [{ id: 'r1', name: 'srv1', type: 'host', address: '10.0.0.5/32', enabled: true, groups: [{ id: 'g-gwt' }, { id: 'g-srv' }] }],
    '/api/networks': [{ id: 'n1', name: 'Office', resources: ['r1'] }],
    '/api/routes': [],
    '/api/networks/n1/routers': [{ peer: 'p-r', enabled: true }],
};
nb.netbirdGet = async (p) => structuredClone(snapshot[p] ?? null);
const netbirdWrites = [];
nb.netbirdReq = async (method, p) => {
    if (method !== 'GET') netbirdWrites.push(`${method} ${p}`);
    return p.endsWith('/resources/r1') ? { status: 200, body: structuredClone(snapshot['/api/networks/resources'][0]) } : { status: 404, body: null };
};
require('../lib/events').addEvent = async () => { };

const ra = require('../lib/remote-access');
const { encodeInstruction, GuacParser, normConfig } = ra._internal;

const viewer = { user_id: 'u1', email: 'dana.levi@example.test', signInName: 'dana', name: 'Dana', oid: 'oid-1', authEnabled: true };
const outsider = { ...viewer, user_id: 'u2' };
const rdp = { protocol: 'rdp', address: '10.0.0.5', port: 3389, width: 1500, height: 800, dpi: 144, fixedScreen: true };
const ssh = { protocol: 'ssh', address: '10.0.0.5', port: 22 };
const base = { server: '10.0.0.5', previous: '', screen: { width: 1920, height: 1080 }, userName: 'signedIn', customUserName: '', domain: 'CORP' };
const crm = { name: 'CRM', protocol: 'rdp', port: 3389 };
const refused = (body, code = 'INVALID_SETTINGS') => assert.rejects(ra.saveConnection(body), (e) => e.code === code, JSON.stringify(body));

test.beforeEach(async () => {
    settings.remote_access_config = JSON.stringify({ enabled: true, networks: ['n1'], idleTimeoutMin: 41, guacdHost: '127.0.0.1', guacdPort: guacd.address().port });
    settings.remote_access_nb = JSON.stringify({ gatewayGroupId: 'g-gw', targetGroupId: 'g-gwt', policyId: 'pol-gw' });
    await ra.loadRemoteAccessConfig();
});
test.afterEach(() => ra.closeAllSessions('test over'));

test('settings for a server are saved, renamed and deleted alone, without a NetBird write', async () => {
    const out = await ra.saveConnection({ ...base, server: 'Server.Example.COM' });
    assert.equal(out.server, 'server.example.com');
    await refused({ ...base, server: 'server.example.com' }, 'CONNECTION_EXISTS');
    await ra.saveConnection({ ...base, previous: 'server.example.com' });
    const saved = JSON.parse(settings.remote_access_config);
    assert.deepEqual(Object.keys(saved.connections), ['10.0.0.5']);
    assert.equal(saved.idleTimeoutMin, 41);
    assert.deepEqual((await ra.deleteConnection('10.0.0.5')).connections, {});
    assert.deepEqual(netbirdWrites, []);
});

test('an edit of settings that another admin deleted or moved does not bring them back', async () => {
    await ra.saveConnection(base);
    await ra.saveConnection({ ...base, previous: base.server, server: '10.0.0.6' });
    await refused({ ...base, previous: base.server }, 'CONNECTION_GONE');
    await refused({ ...base, previous: base.server, server: '10.0.0.7' }, 'CONNECTION_GONE');
    assert.deepEqual(Object.keys(JSON.parse(settings.remote_access_config).connections), ['10.0.0.6']);
});

test('saving the other Remote Access settings keeps the servers', async () => {
    await ra.saveConnection(base);
    await ra.setRemoteAccessConfig({ idleTimeoutMin: 50 }).catch(() => { });
    const saved = JSON.parse(settings.remote_access_config);
    assert.equal(saved.idleTimeoutMin, 50);
    assert.deepEqual(saved.connections['10.0.0.5'].screen, base.screen);
});

test('wrong values are refused on save and dropped from an imported file', async () => {
    await refused({ ...base, server: 'not an address' }, 'INVALID_ADDRESS');
    for (const screen of [{ width: 100, height: 1080 }, { width: 1366, height: 768 }, { width: 1920, height: 1081 }, { width: 1920 }, { width: 9000, height: 1080 }]) await refused({ ...base, screen });
    await refused({ ...base, userName: 'other' });
    await refused({ ...base, userName: 'custom', customUserName: ' ' });
    await refused({ ...base, domain: 'x'.repeat(257) });
    for (const bad of [{ name: ' ' }, { name: 'x'.repeat(65) }, { protocol: 'web' }, { port: 0 }, { port: '3389' }]) await refused({ ...base, bookmark: { ...crm, ...bad } });
    const { connections } = normConfig({ connections: { '10.0.0.5': { screen: { width: 1 }, userName: 'custom', domain: 7 }, 'bad address': base } });
    assert.deepEqual(connections, { '10.0.0.5': { screen: null, userName: 'ask', customUserName: '', domain: '', bookmark: null } });
});

const ARG_NAMES = ['resize-method', 'dpi', 'username', 'password', 'domain'];
const guacd = net.createServer((sock) => {
    const parser = new GuacParser(1 << 20);
    sock.on('data', (d) => {
        for (const ins of parser.push(d.toString('utf8'))) {
            guacd.emit('instruction', ins);
            if (ins.opcode === 'select') sock.write(encodeInstruction('args', ...ARG_NAMES));
            if (ins.opcode === 'connect') sock.write(encodeInstruction('ready', '$c') + encodeInstruction('name', 'srv1'));
        }
    });
});

async function throughTunnel(sessionId) {
    const seen = [];
    const note = (ins) => seen.push(ins);
    guacd.on('instruction', note);
    const ws = Object.assign(new EventEmitter(), { readyState: 1, bufferedAmount: 0, sent: [], close() { this.readyState = 3; }, pause() { }, resume() { } });
    ws.send = (text) => { ws.sent.push(text); ws.emit('sent', text); };
    ra.attachTunnel(sessionId, ws);
    while (!ws.sent.some((t) => t.includes('4.name'))) await once(ws, 'sent');
    ws.emit('message', Buffer.from(encodeInstruction('size', '1400', '700') + encodeInstruction('key', '65', '1')), false);
    while (!seen.some((i) => i.opcode === 'key')) await once(guacd, 'instruction');
    guacd.off('instruction', note);
    const sizes = seen.filter((i) => i.opcode === 'size').map((i) => i.args);
    const args = Object.fromEntries(seen.find((i) => i.opcode === 'connect').args.map((v, i) => [ARG_NAMES[i], v]));
    return { sizes, args };
}

test.before(async () => { guacd.listen(0, '127.0.0.1'); await once(guacd, 'listening'); });
test.after(() => guacd.close());

test('guacd gets the fixed screen, and the window never changes it', async () => {
    await ra.saveConnection(base);
    const s = await ra.createSession(viewer, rdp, '203.0.113.9');
    assert.equal(s.fixedScreen, true);
    const { sizes, args } = await throughTunnel(s.sessionId);
    assert.deepEqual(sizes, [['1920', '1080', '96']]);
    assert.deepEqual(args, { 'resize-method': '', dpi: '96', username: '', password: '', domain: '' });
});

test('without a fixed screen the remote follows the window', async () => {
    const s = await ra.createSession(viewer, rdp, '203.0.113.9');
    const { sizes, args } = await throughTunnel(s.sessionId);
    assert.deepEqual(sizes, [['1500', '800', '144'], ['1400', '700']]);
    assert.equal(args['resize-method'], 'display-update');
});

test('a phone, a tab from an older version, SSH and a server without settings keep the size of the device', async () => {
    await ra.saveConnection(base);
    assert.equal((await ra.createSession(viewer, { ...rdp, fixedScreen: false }, '')).fixedScreen, false);
    assert.equal((await ra.createSession(viewer, { ...rdp, fixedScreen: undefined }, '')).fixedScreen, false);
    assert.equal((await ra.createSession(viewer, { ...ssh, username: 'dana', fixedScreen: true }, '')).fixedScreen, false);
    await ra.deleteConnection('10.0.0.5');
    const plain = await ra.createSession(viewer, rdp, '');
    assert.equal(plain.fixedScreen, false);
    assert.deepEqual(plain.signIn, {});
});

test('the sign-in form gets the name and the domain, SSH only the name', async () => {
    await ra.saveConnection(base);
    assert.deepEqual((await ra.createSession(viewer, rdp, '')).signIn, { username: 'dana', domain: 'CORP' });
    assert.deepEqual((await ra.checkAccess(viewer, ssh)).signIn, { username: 'dana' });
    await ra.saveConnection({ ...base, previous: base.server, userName: 'custom', customUserName: 'kiosk', domain: '' });
    assert.deepEqual((await ra.checkAccess(viewer, rdp)).signIn, { username: 'kiosk' });
    await ra.saveConnection({ ...base, previous: base.server, userName: 'ask' });
    assert.deepEqual((await ra.checkAccess(viewer, rdp)).signIn, { domain: 'CORP' });
});

test('a user without access to the server learns nothing about its settings', async () => {
    await ra.saveConnection(base);
    const r = await ra.checkAccess(outsider, rdp);
    assert.notEqual(r.ok, true);
    assert.equal('signIn' in r, false);
});

test('a user sees only the bookmarks of servers they can reach on that port, by name', async () => {
    await ra.saveConnection({ ...base, bookmark: crm });
    await ra.saveConnection({ ...base, server: 'backup.example.com', bookmark: { name: 'Backup', protocol: 'ssh', port: 22 } });
    await ra.saveConnection({ ...base, server: 'closed-port.example.com', bookmark: { name: 'Closed', protocol: 'rdp', port: 3390 } });
    await ra.saveConnection({ ...base, server: 'unknown.example.com', bookmark: { name: 'Unknown', protocol: 'rdp', port: 3389 } });
    await ra.saveConnection({ ...base, server: 'plain.example.com', bookmark: null });
    ra.setRemoteAccessDeps({ resolve4: async (name) => { if (name.startsWith('unknown')) throw Object.assign(new Error('no'), { code: 'ENOTFOUND' }); return ['10.0.0.5']; } });
    assert.deepEqual(await ra.listBookmarks(viewer), [
        { address: 'backup.example.com', name: 'Backup', protocol: 'ssh', port: 22 },
        { address: '10.0.0.5', ...crm },
    ]);
    assert.deepEqual(await ra.listBookmarks(outsider), []);
});

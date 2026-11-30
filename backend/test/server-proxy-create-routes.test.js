const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { ssoServer } = require('./helpers/sso-server');

const h = ssoServer();
const audits = [];

before(async () => {
    await h.start({
        beforeRequire(d) {
            const core = require('../lib/core');
            core.pool.query = async () => ({ rows: [] });
            Object.assign(d, {
                ensureUsersFresh: async () => { },
                ensurePeersFresh: async () => { },
                resolveViewer: async (oid) => ({ user_id: oid, role: 'admin', name: oid, email: `${oid}@example.com`, auto_groups: [] }),
                fetchUserGroups: async () => [],
                getUserPeerGroupIds: async () => [],
                getApproverGroupIds: () => [],
                isActiveDelegate: async () => false,
                resolveFeaturePerms: () => ({ 'proxy.manage': true }),
                getAllGrants: async () => ({}),
                recordAudit: async (entry) => { audits.push(entry); },
            });
        },
    });
    h.netbird.answers['/api/reverse-proxies/services'] = { id: 'svc-1' };
});
after(() => h.stop());

const created = () => h.netbird.seen.filter(s => s === 'POST /api/reverse-proxies/services');

test('the old create paths are gone, so a page from before this change creates nothing', async () => {
    const before = created().length;
    for (const path of ['/api/reverse-proxy-services', '/api/reverse-proxy-services/expose-docker']) {
        const r = await h.call('admin', 'POST', path, { domain: 'svc.example.com', cluster: 'c1', target: { type: 'peer', id: 'p1', port: 80 } });
        assert.equal(r.status, 404, `${path}: ${r.text}`);
    }
    assert.equal(created().length, before);
});

test('create: protected in one request, refused with 400 when the protection is malformed', async () => {
    const before = created().length;
    const password = crypto.randomBytes(12).toString('hex');
    const ok = await h.call('admin', 'POST', '/api/reverse-proxy-services/create', {
        domain: 'svc.example.com', cluster: 'c1', target: { type: 'peer', id: 'p1', port: 80 },
        auth: { password: { enabled: true, value: password } },
    });
    assert.equal(ok.status, 200, ok.text);
    assert.deepEqual(ok.json.protection, ['password']);
    assert.equal(created().length, before + 1);
    const entry = audits.find(a => a.action === 'proxy.create');
    assert.ok(entry, 'the create is audited');
    assert.match(JSON.stringify(entry), /"protection":"password"/);
    assert.ok(!JSON.stringify(audits).includes(password));

    const bad = await h.call('admin', 'POST', '/api/reverse-proxy-services/create', {
        domain: 'svc2.example.com', cluster: 'c1', target: { type: 'peer', id: 'p1', port: 80 },
        access: { allowedCidrs: '10.0.0.0/8' },
    });
    assert.equal(bad.status, 400, bad.text);
    assert.equal(created().length, before + 1);
});

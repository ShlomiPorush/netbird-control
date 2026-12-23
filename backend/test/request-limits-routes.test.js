const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { ssoServer } = require('./helpers/sso-server');

const h = ssoServer();
const settings = new Map();
const audits = [];

before(async () => {
    await h.start({
        beforeRequire(db) {
            const core = require('../lib/core');
            core.pool.query = async (sql, params = []) => {
                if (/SELECT value FROM app_settings/.test(sql)) return { rows: settings.has(params[0]) ? [{ value: settings.get(params[0]) }] : [] };
                if (/INTO app_settings/.test(sql) && params.length > 1) settings.set(params[0], params[1]);
                return { rows: [], rowCount: 0 };
            };
            core.pool.connect = async () => ({ query: core.pool.query, release() { } });
            Object.assign(db, {
                ensureUsersFresh: async () => { },
                ensurePeersFresh: async () => { },
                resolveViewer: async (oid) => ({ user_id: oid, role: oid === 'admin' ? 'admin' : 'user', name: oid, email: `${oid}@example.com`, auto_groups: [] }),
                fetchUserGroups: async () => [],
                getUserPeerGroupIds: async () => [],
                getApproverGroupIds: () => [],
                isActiveDelegate: async () => false,
                recordAudit: async (e) => { audits.push(e); },
            });
        },
    });
});
after(() => h.stop());

test('only an admin reads or changes the request limits, and a change is audited', async () => {
    assert.equal((await h.call('plain', 'GET', '/api/request-limits')).status, 403);
    assert.equal((await h.call('plain', 'PUT', '/api/request-limits', { networks: false })).status, 403);
    assert.equal(settings.has('request_limits'), false);
    const saved = await h.call('admin', 'PUT', '/api/request-limits', { networks: false, block: [{ type: 'resource', id: 'web', name: 'Web' }] });
    assert.equal(saved.status, 200, saved.text);
    const expected = { networks: false, ranges: true, profiles: true, blocked: [{ type: 'resource', id: 'web', name: 'Web' }] };
    assert.deepEqual(saved.json, expected);
    assert.deepEqual((await h.call('admin', 'GET', '/api/request-limits')).json, expected);
    assert.equal(audits.filter((a) => a.action === 'settings.request_limits').length, 1);
});

test('anyone who may request access can check a link, and an unknown target is a 400', async () => {
    const r = await h.call('plain', 'GET', '/api/access-requests/limit?type=network&id=gone');
    assert.equal(r.status, 400, r.text);
    assert.match(r.json.error, /no longer offered/);
});

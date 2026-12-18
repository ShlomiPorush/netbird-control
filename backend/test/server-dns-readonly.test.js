const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { ssoServer } = require('./helpers/sso-server');

const h = ssoServer();
const audits = [];
before(async () => {
    await h.start({
        env: { NETBIRD_READONLY: 'true' },
        beforeRequire: (db) => {
            db.resolveViewer = async (sub) => ({ user_id: sub, email: `${sub}@example.com`, name: sub, role: 'admin', auto_groups: [] });
            db.isActiveDelegate = async () => false;
            db.recordAudit = async (entry) => { audits.push(entry); };
            const core = require('../lib/core');
            core.pool.query = async () => ({ rows: [], rowCount: 0 });
            core.pool.connect = async () => ({ query: core.pool.query, release() { } });
        },
    });
});
after(() => h.stop());

test('a read-only instance reads DNS but sends no change to NetBird', async () => {
    h.netbird.answers['/api/dns/nameservers'] = [{ id: 'ns1', name: 'Office DNS' }];
    const list = await h.call('admin', 'GET', '/api/dns/nameservers');
    assert.equal(list.status, 200, list.text);
    assert.deepEqual(list.json, [{ id: 'ns1', name: 'Office DNS' }]);
    h.netbird.seen.length = 0;
    for (const [method, path] of [['POST', '/api/dns/nameservers'], ['PUT', '/api/dns/settings'], ['DELETE', '/api/dns/zones/z1/records/r1']]) {
        const r = await h.call('admin', method, path, method === 'DELETE' ? undefined : { name: 'x' });
        assert.equal(r.status, 502, `${method} ${path}: ${r.text}`);
        assert.match(r.json.error, /read-only/);
        assert.equal(r.json.code, undefined);
    }
    assert.deepEqual(h.netbird.seen.filter((s) => !s.startsWith('GET ')), []);
    assert.deepEqual(audits, []);
});

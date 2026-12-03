const { Pool } = require('pg');
const { ssoServer } = require('./sso-server');
const { createDatabase } = require('./pg-test');

const TENANT = 'account-tenant-activity';
const GRANTS = {
    watcher: { 'activity.all': true },
    auditor: { 'audit.view': true },
    support: { 'tenants.support': true },
};

function activityServer() {
    const h = ssoServer();
    let database;
    let client;
    let pool;

    async function start() {
        database = await createDatabase();
        pool = new Pool(database.config);
        const core = require('../../lib/core');
        core.pool.query = pool.query.bind(pool);
        core.pool.connect = pool.connect.bind(pool);
        await h.start({
            async beforeRequire(db) {
                const realPerms = db.resolveFeaturePerms;
                Object.assign(db, {
                    ensureUsersFresh: async () => { },
                    ensurePeersFresh: async () => { },
                    resolveViewer: async (oid) => ({ user_id: oid, role: oid === 'admin' ? 'admin' : 'user', name: oid, email: `${oid}@example.com`, auto_groups: [] }),
                    fetchUserGroups: async () => [],
                    getUserPeerGroupIds: async () => [],
                    getApproverGroupIds: () => [],
                    isActiveDelegate: async () => false,
                    resolveFeaturePerms: (a) => ({ ...realPerms(a), ...(GRANTS[a.userId] || {}) }),
                    listMspSwitcher: async () => [{ id: TENANT }],
                    listMspTenants: async () => [],
                    tenantAccessError: async () => '',
                    getOwnNetbirdUserId: async () => '',
                });
                await db.initializeDatabase();
            },
        });
        client = await database.client();
    }

    async function stop() {
        await h.stop();
        await client.end();
        await pool.end();
        await database.drop();
    }

    const get = (sub, path, { tenant = false } = {}) => h.call(sub, 'GET', path, undefined, tenant ? { 'x-tenant-account': TENANT } : {});
    const sql = (text, params) => client.query(text, params);

    return { start, stop, get, sql, TENANT };
}

module.exports = { activityServer, TENANT };

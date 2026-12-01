const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { seamSkipReason, createDatabase, cleanups } = require('../helpers/pg-test');
const { startInstance } = require('../helpers/instances');

const APP = path.join(__dirname, 'scenarios', 'app.js');

async function startApp(t) {
    const database = await createDatabase();
    const cleanup = cleanups(t);
    cleanup(() => database.drop());
    const app = await startInstance(database.env, APP, { name: 'A' });
    cleanup(() => app.stop());
    await app.call('init');
    return app;
}

const tagsOf = async (app) => Object.fromEntries(
    (await app.call('sql', { text: `SELECT peer_id, tags FROM peer_meta ORDER BY peer_id` })).map((r) => [r.peer_id, r.tags]),
);

test('bulk tagging merges the new tags into every selected device', { skip: seamSkipReason() }, async (t) => {
    const app = await startApp(t);
    await app.call('db', { fn: 'setPeerMeta', args: ['p1', { note: 'kept', tags: ['old'] }, { email: 'admin@example.com' }] });
    const out = await app.call('db', { fn: 'bulkTagPeers', args: [['p1', 'p2'], ['new'], { email: 'admin@example.com' }] });
    assert.deepEqual(out, { updated: 2, tags: ['new'] });
    const tags = await tagsOf(app);
    assert.deepEqual([...tags.p1].sort(), ['new', 'old']);
    assert.deepEqual(tags.p2, ['new']);
    const note = await app.call('sql', { text: `SELECT note FROM peer_meta WHERE peer_id = 'p1'` });
    assert.equal(note[0].note, 'kept');
});

test('a bulk tag write that fails for one device changes no device', { skip: seamSkipReason() }, async (t) => {
    const app = await startApp(t);
    await app.call('db', { fn: 'setPeerMeta', args: ['p3', { note: '', tags: ['old'] }, { email: 'admin@example.com' }] });
    await app.call('sql', { text: `
        CREATE FUNCTION refuse_bad_peer() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            IF NEW.peer_id = 'p-bad' THEN RAISE EXCEPTION 'refused for the test'; END IF;
            RETURN NEW;
        END $$` });
    await app.call('sql', { text: `CREATE TRIGGER refuse_bad_peer BEFORE INSERT OR UPDATE ON peer_meta FOR EACH ROW EXECUTE FUNCTION refuse_bad_peer()` });
    await assert.rejects(
        app.call('db', { fn: 'bulkTagPeers', args: [['p1', 'p3', 'p-bad', 'p4'], ['new'], { email: 'admin@example.com' }] }),
        /refused for the test/,
    );
    assert.deepEqual(await tagsOf(app), { p3: ['old'] });
});

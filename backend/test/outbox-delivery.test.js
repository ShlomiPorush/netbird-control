const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');

const http = require('../lib/http');
let reply = null;
let sends = 0;
http.httpJson = async () => { sends++; return reply; };

const mail = require('../lib/mail');
const mailed = [];
mail.sendMail = async (m) => { mailed.push(m.to); };
mail.getSmtpConfig = () => ({ enabled: true });

const core = require('../lib/core');
let rows = [];
const done = [];
const settings = {};
let mirroredUsers = [];
core.pool.query = async (sql, params = []) => {
    if (/FROM app_settings/.test(sql)) return { rows: params[0] in settings ? [{ value: settings[params[0]] }] : [] };
    if (/FROM users WHERE user_id/.test(sql)) return { rows: mirroredUsers.filter((u) => u.user_id === params[0]) };
    if (/^SELECT \* FROM outbox/.test(sql)) return { rows: rows.splice(0) };
    if (/^DELETE FROM outbox/.test(sql)) { done.push(['deleted', params[0]]); return { rows: [] }; }
    if (/^UPDATE outbox/.test(sql)) { done.push(['kept', params[0], params[1], params[3]]); return { rows: [] }; }
    return { rows: [] };
};

const tg = require('../lib/telegram');
tg._setTelegramSleepForTests(async () => { });
const db = require('../db');

const telegram = (state) => Object.assign(tg.getTelegramState(), { enabled: true, token: crypto.randomBytes(16).toString('hex'), chatId: '-1001', categories: {} }, state);
const queue = () => { rows = [{ id: 7, tenant: '', channel: 'anomaly-alert', payload: { html: 'moved' }, attempts: 0 }]; done.length = 0; sends = 0; };

test('an alert Telegram accepted leaves the queue', async () => {
    telegram();
    reply = { status: 200, body: { ok: true, result: { message_id: 1, chat: { id: -1001 } } } };
    queue();
    await db.deliverOutbox();
    assert.deepEqual(done, [['deleted', 7]]);
    assert.equal(sends, 1);
});

test('an alert Telegram refused stays queued for another try', async () => {
    telegram();
    reply = { status: 403, raw: '{"ok":false,"description":"Forbidden"}' };
    queue();
    await db.deliverOutbox();
    assert.deepEqual(done, [['kept', 7, 1, 'pending']]);
});

test('an alert with Telegram off or the alerts category off leaves the queue without a send', async () => {
    for (const state of [{ enabled: false }, { categories: { alerts: { enabled: false } } }]) {
        telegram(state);
        queue();
        await db.deliverOutbox();
        assert.deepEqual(done, [['deleted', 7]]);
        assert.equal(sends, 0);
    }
});

const queueEmail = (channel) => {
    rows = [{ id: 9, tenant: '', channel, payload: { to: 'dana@example.com', name: 'Dana', device: 'laptop', at: '2026-12-01T14:03:29Z' }, attempts: 1 }];
    done.length = 0; mailed.length = 0;
};

test('a waiting sign-in email is sent while the switch is on and dropped once it is turned off', async () => {
    settings.sign_in_email = 'true';
    queueEmail('sign-in-email');
    await db.deliverOutbox();
    assert.deepEqual(mailed, ['dana@example.com']);
    assert.deepEqual(done, [['deleted', 9]]);

    settings.sign_in_email = 'false';
    queueEmail('sign-in-email');
    await db.deliverOutbox();
    assert.deepEqual(mailed, []);
    assert.deepEqual(done, [['deleted', 9]]);
});

test('an email queued before its owner was known goes to the owner once NetBird knows them, and waits until then', async () => {
    settings.sign_in_email = 'true';
    const queueForNewUser = () => {
        rows = [{ id: 9, tenant: '', channel: 'sign-in-email', payload: { userId: 'u2', to: '', name: '', device: 'noa-laptop' }, attempts: 0 }];
        done.length = 0; mailed.length = 0;
    };
    mirroredUsers = [];
    reply = { status: 200, body: [] };
    queueForNewUser();
    await db.deliverOutbox();
    assert.deepEqual(mailed, []);
    assert.deepEqual(done, [['kept', 9, 1, 'pending']]);

    mirroredUsers = [{ user_id: 'u2', display_name: 'Noa', email: 'noa@example.com' }];
    queueForNewUser();
    await db.deliverOutbox();
    assert.deepEqual(mailed, ['noa@example.com']);
    assert.deepEqual(done, [['deleted', 9]]);
});

test('a waiting compliance email is dropped once its switch is turned off', async () => {
    settings.compliance_blocked_email = 'false';
    queueEmail('compliance-email');
    await db.deliverOutbox();
    assert.deepEqual(mailed, []);
    assert.deepEqual(done, [['deleted', 9]]);
});

test('a waiting automatic approval email goes to the device owner by default and is dropped once its switch is turned off', async () => {
    mirroredUsers = [{ user_id: 'u2', display_name: 'Noa', email: 'noa@example.com' }];
    const queueApproval = () => {
        rows = [{ id: 9, tenant: '', channel: 'auto-bypass-email', payload: { userId: 'u2', device: 'phone' }, attempts: 0 }];
        done.length = 0; mailed.length = 0;
    };
    queueApproval();
    await db.deliverOutbox();
    assert.deepEqual(mailed, ['noa@example.com']);
    assert.deepEqual(done, [['deleted', 9]]);

    settings.auto_bypass_email = 'false';
    queueApproval();
    await db.deliverOutbox();
    assert.deepEqual(mailed, []);
    assert.deepEqual(done, [['deleted', 9]]);
});

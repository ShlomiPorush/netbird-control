const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { ssoServer } = require('./helpers/sso-server');

const h = ssoServer();
const audits = [];
const settings = new Map();
let failReadOf = '';

function settingsQuery(sql, params = []) {
    if (/^SELECT value FROM app_settings WHERE key = \$1/.test(sql)) {
        if (params[0] === failReadOf) throw new Error('connection terminated unexpectedly');
        return settings.has(params[0]) ? { rows: [{ value: settings.get(params[0]) }], rowCount: 1 } : { rows: [], rowCount: 0 };
    }
    if (/^INSERT INTO app_settings[\s\S]*DO NOTHING/.test(sql)) {
        if (!settings.has(params[0])) settings.set(params[0], null);
        return { rows: [], rowCount: 1 };
    }
    if (/^INSERT INTO app_settings/.test(sql)) {
        settings.set(params[0], params[1]);
        return { rows: [], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
}

before(async () => {
    await h.start({
        env: { NETBIRD_READONLY: '' },
        beforeRequire(db) {
            const core = require('../lib/core');
            core.pool.query = async (sql, params) => settingsQuery(sql, params);
            core.pool.connect = async () => ({ query: async (sql, params) => settingsQuery(sql, params), release() { } });
            Object.assign(db, {
                resolveViewer: async (sub) => ({ user_id: sub, email: `${sub}@example.com`, name: sub, role: 'admin', auto_groups: [] }),
                isActiveDelegate: async () => false,
                recordAudit: async (entry) => { audits.push(entry); },
            });
        },
    });
});
after(() => h.stop());

const admin = (method, path, body, headers) => h.call('admin-user', method, path, body, headers);

test('every email setting reads from one place, with the compliance and automatic approval emails on and the sign-in email off by default', async () => {
    const r = await admin('GET', '/api/email-notifications');
    assert.equal(r.status, 200, r.text);
    assert.deepEqual(r.json, {
        smtpEnabled: false,
        netbirdCloud: false,
        complianceBlockedEmail: true,
        autoBypassEmail: true,
        signInEmail: false,
        reviewEmails: [],
        cloudStatusEmails: [],
        overlapEmails: [],
        mspDigestEmails: [],
    });
});

test('a save changes only the fields it sends and audits only those', async () => {
    audits.length = 0;
    const r = await admin('PUT', '/api/email-notifications', { signInEmail: true, reviewEmails: [' Ops@Example.com ', 'ops@example.com', ''] });
    assert.equal(r.status, 200, r.text);
    assert.equal(r.json.signInEmail, true);
    assert.equal(r.json.complianceBlockedEmail, true);
    assert.deepEqual(r.json.reviewEmails, ['ops@example.com']);
    assert.deepEqual(r.json.overlapEmails, []);
    const entry = audits.find((a) => a.action === 'settings.email-notifications');
    assert.ok(entry, JSON.stringify(audits));
    assert.deepEqual(entry.meta, { signInEmail: 'on', reviewEmails: '1 recipient(s)' });
});

test('the automatic approval email can be turned off and on again', async () => {
    for (const value of [false, true]) {
        audits.length = 0;
        const r = await admin('PUT', '/api/email-notifications', { autoBypassEmail: value });
        assert.equal(r.status, 200, r.text);
        assert.equal(r.json.autoBypassEmail, value);
        assert.equal(settings.get('auto_bypass_email'), String(value));
        assert.deepEqual(audits.find((a) => a.action === 'settings.email-notifications').meta, { autoBypassEmail: value ? 'on' : 'off' });
    }
});

test('an invalid address refuses the whole save', async () => {
    const before = (await admin('GET', '/api/email-notifications')).json;
    const r = await admin('PUT', '/api/email-notifications', { complianceBlockedEmail: false, overlapEmails: ['netops@example.com', 'not-an-email'] });
    assert.equal(r.status, 400, r.text);
    assert.match(r.json.error, /not-an-email/);
    assert.deepEqual((await admin('GET', '/api/email-notifications')).json, before);
});

test('a recipient list with anything but text is refused', async () => {
    const before = (await admin('GET', '/api/email-notifications')).json;
    assert.notEqual(before.reviewEmails.length, 0);
    for (const value of [[null], [false], ['ok@example.com', 1]]) {
        const r = await admin('PUT', '/api/email-notifications', { reviewEmails: value });
        assert.equal(r.status, 400, `${JSON.stringify(value)}: ${r.text}`);
    }
    assert.deepEqual((await admin('GET', '/api/email-notifications')).json, before);
});

test('a switch that is not true or false is refused', async () => {
    const before = (await admin('GET', '/api/email-notifications')).json;
    for (const value of ['false', 1, {}, null]) {
        const r = await admin('PUT', '/api/email-notifications', { signInEmail: value });
        assert.equal(r.status, 400, `${JSON.stringify(value)}: ${r.text}`);
    }
    assert.deepEqual((await admin('GET', '/api/email-notifications')).json, before);
});

test('saving Security without recipients keeps the recipients set on the email page', async () => {
    await admin('PUT', '/api/email-notifications', { cloudStatusEmails: ['noc@example.com'] });
    const r = await admin('PUT', '/api/security-config', { anomalyEnabled: false });
    assert.equal(r.status, 200, r.text);
    const now = (await admin('GET', '/api/email-notifications')).json;
    assert.deepEqual(now.cloudStatusEmails, ['noc@example.com']);
    assert.deepEqual(now.reviewEmails, ['ops@example.com']);
});

test('saving the digest schedule keeps the digest recipients set on the email page', async () => {
    const set = await admin('PUT', '/api/email-notifications', { mspDigestEmails: ['msp@example.com'] });
    assert.deepEqual(set.json.mspDigestEmails, ['msp@example.com']);
    const r = await admin('PUT', '/api/msp-digest', { enabled: true, day: 2, hour: 9, telegram: false });
    assert.equal(r.status, 200, r.text);
    assert.deepEqual(r.json, { enabled: true, day: 2, hour: 9, telegram: false, emails: ['msp@example.com'] });
    await admin('PUT', '/api/email-notifications', { mspDigestEmails: ['ops@example.com', 'msp@example.com'] });
    assert.deepEqual((await admin('GET', '/api/msp-digest')).json, { enabled: true, day: 2, hour: 9, telegram: false, emails: ['ops@example.com', 'msp@example.com'] });
});

test('a failed read of the digest settings saves nothing instead of resetting them', async () => {
    const stored = settings.get('msp_digest');
    failReadOf = 'msp_digest';
    try {
        assert.equal((await admin('GET', '/api/email-notifications')).status, 500);
        assert.equal((await admin('GET', '/api/msp-digest')).status, 500);
        const recipients = await admin('PUT', '/api/email-notifications', { mspDigestEmails: ['other@example.com'] });
        assert.equal(recipients.status, 500, recipients.text);
        const schedule = await admin('PUT', '/api/msp-digest', { enabled: false, day: 0, hour: 0, telegram: true });
        assert.notEqual(schedule.status, 200, schedule.text);
    } finally {
        failReadOf = '';
    }
    assert.equal(settings.get('msp_digest'), stored);
});

test('the SMTP connection no longer carries or changes the email switches', async () => {
    const before = (await admin('GET', '/api/email-notifications')).json;
    const r = await admin('PUT', '/api/integrations/smtp', { enabled: true, host: 'smtp.example.com', port: 587, complianceBlockedEmail: false, signInEmail: false });
    assert.equal(r.status, 200, r.text);
    assert.equal('signInEmail' in r.json, false);
    assert.equal('complianceBlockedEmail' in (await admin('GET', '/api/integrations/smtp')).json, false);
    const now = (await admin('GET', '/api/email-notifications')).json;
    assert.equal(now.smtpEnabled, true);
    assert.equal(now.signInEmail, before.signInEmail);
    assert.equal(now.complianceBlockedEmail, before.complianceBlockedEmail);
});

test('email notifications are not available while managing a tenant', async () => {
    const r = await admin('GET', '/api/email-notifications', undefined, { 'x-tenant-account': 'tenant-1' });
    assert.equal(r.status, 403, r.text);
    assert.match(r.json.error, /managing a tenant/);
});

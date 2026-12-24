const test = require('node:test');
const assert = require('node:assert/strict');

process.env.BASE_URL = 'https://control.example.com';
const messages = require('../lib/mail-messages');

const readable = (html) => html.replace(/<style>.*?<\/style>/gs, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('the sign-in email shows who signed in, where and when', () => {
    const text = readable(messages.signInMail({ name: 'Dana', device: 'PC-1', os: 'Windows 11', location: '', ip: '203.0.113.5', when: '15/12/2026, 10:00' }));
    assert.match(text, /Hi Dana, your account just signed in on PC-1 \./);
    assert.match(text, /Operating System Windows 11 IP Address 203\.0\.113\.5 Time 15\/12\/2026, 10:00/);
    assert.doesNotMatch(text, /Location/);
});

test('the automatic approval email asks the owner to reconnect in the NetBird app, with no button to another app', () => {
    const text = readable(messages.deviceAutoApprovedMail({ name: 'Dana', device: 'Pixel 8' }));
    assert.doesNotMatch(text, /Open NetBird Control/);
    assert.match(text, /Device Approved Hi Dana, your device Pixel 8 was blocked when it connected, and it has now been approved\. To get access, open the NetBird app on this device, disconnect, and connect again\./);
    assert.match(text, /Device Pixel 8/);
});

test('the blocked-device email opens the Request Access page', () => {
    const html = messages.deviceBlockedMail({ name: '', device: 'PC-1', reason: 'OS version is too old' });
    assert.match(html, /<a href="https:\/\/control\.example\.com\/request-access"[^>]*>Open Request Access<\/a>/);
    assert.match(readable(html), /Hi there, .*Blocked Because OS version is too old/);
});

test('a bypass that ended says whether the device was deleted, expired or removed', () => {
    const text = (why) => readable(messages.bypassEndedMail({ name: 'Dana', device: 'PC-1', why }));
    assert.match(text('deleted'), /Temporary Device Deleted .* has been deleted/);
    assert.match(text('expired'), /Device Bypass Ended .* has expired/);
    assert.match(text('removed'), /Device Bypass Ended .* has been removed/);
});

test('the fleet digest keeps every figure of every tenant without a wide table', () => {
    const html = messages.mspDigestMail({
        generatedAt: '13/12/2026, 08:00',
        totals: { activeUsers: 61, billedUsers: 58, peers: 134, issues: 1 },
        tenants: [
            { name: 'A & B', plan: 'Business', users: '38/41', billed: '37', peers: 86, online: 71, offline30d: 4, outdated: 9, issues: 1, missing: ['telegram', 'events-webhook'] },
            { name: 'Retail', plan: 'Team', users: '19/19', billed: '19', peers: 42, online: 40, offline30d: 0, outdated: 3, issues: 0, missing: [] },
        ],
    });
    const text = readable(html);
    assert.match(text, /2 tenants, generated 13\/12\/2026, 08:00\./);
    assert.match(text, /61 Active Users 58 Billed Users 134 Peers 1 Known Issues/);
    assert.match(text, /A &amp; B Business 1 issue 38\/41 Users 37 Billed 86 Peers 71 Online 4 Offline 30d\+ 9 Outdated Missing telegram, events-webhook/);
    assert.match(text, /Retail Team No issues 19\/19 Users 19 Billed 42 Peers 40 Online 0 Offline 30d\+ 3 Outdated/);
    const widestRow = Math.max(...html.split('<tr>').map(row => (row.split('</tr>')[0].match(/<td/g) || []).length));
    assert.equal(widestRow, 3);
});

test('a digest of 30 tenants stays under the 102 KB at which Gmail cuts an email', () => {
    const tenant = { name: 'Example Retail Group', plan: 'Free Trial (6 days left)', users: '119/119', billed: '119', peers: 1042, online: 940, offline30d: 12, outdated: 31, issues: 12, missing: ['service-user', 'events-webhook', 'telegram'] };
    const html = messages.mspDigestMail({ generatedAt: '13/12/2026, 08:00', totals: { activeUsers: 1, billedUsers: 1, peers: 1, issues: 1 }, tenants: Array(30).fill(tenant) });
    assert.ok(Buffer.byteLength(html) < 102_000, `${Buffer.byteLength(html)} bytes`);
});

test('the access review lists open access, and says None when there is none', () => {
    const base = { overview: [['Pending Requests', 0]], week: [['Billed Users', '']], hygiene: [['Open Address Conflicts', 2]] };
    const open = readable(messages.accessReviewMail({ ...base, grants: [['Dana', 'Server 1, Server 2']], bypasses: [['PC-1', 'dana@example.com - unlimited']] }));
    assert.match(open, /Active Temporary Grants \(1\) Dana Server 1, Server 2 Active Device Bypasses \(1\) PC-1 dana@example\.com - unlimited/);
    assert.match(open, /Pending Requests 0 .*Open Address Conflicts 2/);
    assert.doesNotMatch(open, /This Week/);
    assert.match(readable(messages.accessReviewMail({ ...base, grants: [], bypasses: [] })), /Grants \(0\) None Active Device Bypasses \(0\) None/);
});

test('the cloud incident email opens the incident itself', () => {
    const html = messages.cloudIncidentMail({ heading: 'NetBird Cloud Incident', started: true, rows: [['Incident', 'Signal'], undefined, false], url: 'https://status.netbird.io/incidents/i1' });
    assert.match(html, /<a href="https:\/\/control\.example\.com"/);
    assert.match(html, /<a href="https:\/\/status\.netbird\.io\/incidents\/i1"[^>]*>Open the Incident<\/a>/);
});

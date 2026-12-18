const test = require('node:test');
const assert = require('node:assert/strict');

const { checkAddressOverlaps } = require('../lib/address-overlaps');
const { domainLookup } = require('../lib/address-dns');
const addressDns = require('../lib/address-dns');

let dnsAnswers = {};
addressDns.resolve4 = async (name) => {
    const answer = dnsAnswers[name];
    if (answer instanceof Error) throw answer;
    if (!answer) throw Object.assign(new Error('not found'), { code: 'ENOTFOUND' });
    return answer;
};

const res = (id, networkId, address) => ({ id, name: id, address, networkId, networkName: networkId.toUpperCase() });
let inventory;
let allowed;
let stored;
let sent;
let sendResult;

function reset() {
    inventory = [res('db', 'office', '10.0.0.5/32'), res('lab-host', 'lab', '192.168.50.7/32')];
    allowed = [];
    stored = null;
    sent = [];
    sendResult = { ok: true };
    dnsAnswers = {};
}

const run = (settings = {}, extra = {}) => checkAddressOverlaps({
    settings: { overlapAlerts: true, overlapEmails: ['sec@example.test'], ...settings },
    readInventory: async () => {
        if (inventory instanceof Error) throw inventory;
        return inventory.map(r => ({ ...r }));
    },
    readAllowedNetworkIds: async () => allowed,
    store: { get: async () => stored, set: async (v) => { stored = v; } },
    send: async (mail) => { sent.push(mail); return sendResult; },
    smtpEnabled: true,
    lookup: domainLookup(),
    ...extra,
});
const seen = () => JSON.parse(stored).map(key => key.split('|').map(side => side.split('@')[0]).sort().join('|')).sort();

test('the first run records what already overlaps and sends nothing', async () => {
    reset();
    inventory.push(res('copy', 'lab', '10.0.0.5'));
    await run();
    assert.deepEqual(seen(), ['copy|db']);
    assert.deepEqual(sent, []);
});

test('a new overlap is emailed once, to every recipient, and not again', async () => {
    reset();
    await run({ overlapEmails: ['a@example.test', 'b@example.test'] });
    inventory.push(res('copy', 'lab', '10.0.0.0/24'));
    await run({ overlapEmails: ['a@example.test', 'b@example.test'] });
    assert.deepEqual(sent.map(m => m.to), ['a@example.test', 'b@example.test']);
    assert.equal(sent[0].tag, 'address-overlap');
    assert.match(sent[0].subject, /^New address overlap between networks$/);
    assert.match(sent[0].html, /OFFICE: db \(10\.0\.0\.5\/32\)/);
    assert.match(sent[0].html, /LAB: copy \(10\.0\.0\.0\/24\)/);
    await run({ overlapEmails: ['a@example.test', 'b@example.test'] });
    assert.equal(sent.length, 2);
});

test('domains are compared by what they resolve to', async () => {
    reset();
    await run();
    inventory.push(res('files', 'lab', 'files.example.test'), res('wiki', 'dmz', 'wiki.example.test'), res('docs', 'office', 'docs.example.test'));
    dnsAnswers['files.example.test'] = ['10.0.0.5'];
    dnsAnswers['wiki.example.test'] = ['172.20.0.9'];
    dnsAnswers['docs.example.test'] = ['172.20.0.9'];
    await run();
    assert.equal(sent.length, 1);
    assert.match(sent[0].subject, /^2 new address overlaps/);
    assert.deepEqual(seen(), ['db|files', 'docs|wiki']);
    assert.match(sent[0].html, /Resolves to the same address as/);
});

test('overlaps inside one network, resources without a network, and networks that allow them are left out', async () => {
    reset();
    await run();
    inventory.push(res('same-net', 'office', '10.0.0.5'), { id: 'loose', name: 'loose', address: '10.0.0.5', networkId: null }, res('open', 'open-net', '10.0.0.5'));
    allowed = ['open-net'];
    await run();
    assert.deepEqual(sent, []);
    assert.deepEqual(seen(), []);
});

test('an overlap whose email was not delivered is sent again on the next run', async () => {
    reset();
    await run();
    inventory.push(res('copy', 'lab', '10.0.0.5'));
    sendResult = { ok: false, error: 'smtp down' };
    await run();
    assert.deepEqual(seen(), []);
    sendResult = { ok: true };
    await run();
    assert.equal(sent.length, 2);
    assert.deepEqual(seen(), ['copy|db']);
});

test('with no recipients or no SMTP, new overlaps are recorded without an email', async () => {
    reset();
    await run();
    inventory.push(res('copy', 'lab', '10.0.0.5'));
    await run({ overlapEmails: [] });
    assert.deepEqual(seen(), ['copy|db']);
    inventory.push(res('copy2', 'dmz', '192.168.50.7'));
    await run({}, { smtpEnabled: false });
    assert.deepEqual(sent, []);
    assert.deepEqual(seen(), ['copy2|lab-host', 'copy|db']);
});

test('while the alerts are off nothing is scanned, and turning them on sends what is new since the last scan', async () => {
    reset();
    inventory.push(res('copy', 'lab', '10.0.0.5'));
    await run();
    const before = stored;
    inventory.push(res('copy2', 'dmz', '192.168.50.7'));
    await run({ overlapAlerts: false });
    assert.equal(stored, before);
    await run();
    assert.equal(sent.length, 1);
    assert.match(sent[0].html, /copy2/);
});

test('a domain whose DNS answers change between scans is sent once', async () => {
    reset();
    inventory.push(res('files', 'lab', 'files.example.test'));
    await run();
    for (const ips of [['10.0.0.5'], ['172.20.0.1'], ['10.0.0.5'], ['172.20.0.1'], ['10.0.0.5']]) {
        dnsAnswers['files.example.test'] = ips;
        await run();
    }
    assert.equal(sent.length, 1);
});

test('a resource whose address changes is a new overlap', async () => {
    reset();
    inventory.push(res('copy', 'lab', '10.0.0.5'));
    await run();
    inventory.find(r => r.id === 'copy').address = '10.0.0.0/29';
    await run();
    assert.equal(sent.length, 1);
});

test('a long list of new overlaps is cut short in the email, with the count of the rest', async () => {
    reset();
    await run();
    for (let i = 0; i < 60; i++) inventory.push(res(`copy${i}`, 'lab', '10.0.0.5'));
    await run();
    assert.equal(sent.length, 1);
    assert.match(sent[0].subject, /^60 new address overlaps/);
    assert.match(sent[0].html, /10 more overlaps not listed here/);
    assert.equal((sent[0].html.match(/Same or overlapping address as/g) || []).length, 50);
});

test('a domain DNS cannot answer for keeps its known overlaps, so they are not sent again', async () => {
    reset();
    inventory.push(res('files', 'lab', 'files.example.test'));
    dnsAnswers['files.example.test'] = ['10.0.0.5'];
    await run();
    assert.deepEqual(seen(), ['db|files']);
    dnsAnswers['files.example.test'] = Object.assign(new Error('timeout'), { code: 'ETIMEOUT' });
    await run();
    assert.deepEqual(seen(), ['db|files']);
    dnsAnswers['files.example.test'] = ['10.0.0.5'];
    await run();
    assert.deepEqual(sent, []);
});

test('an overlap that went away and comes back is sent again', async () => {
    reset();
    inventory.push(res('copy', 'lab', '10.0.0.5'));
    await run();
    inventory = inventory.filter(r => r.id !== 'copy');
    await run();
    assert.deepEqual(seen(), []);
    inventory.push(res('copy', 'lab', '10.0.0.5'));
    await run();
    assert.equal(sent.length, 1);
});

test('when NetBird cannot list the resources, the run fails and what was seen stays', async () => {
    reset();
    inventory.push(res('copy', 'lab', '10.0.0.5'));
    await run();
    const before = stored;
    inventory = new Error('NetBird unavailable');
    await assert.rejects(run(), /NetBird unavailable/);
    assert.equal(stored, before);
});

test('a tenant overlap names the account and does not link to the main account\'s networks', async () => {
    reset();
    await run({}, { account: 'Acme' });
    inventory.push(res('copy', 'lab', '10.0.0.5'));
    await run({}, { account: 'Acme' });
    assert.match(sent[0].subject, /between networks \[Acme\]$/);
    assert.match(sent[0].html, /Switch to <b[^>]*>Acme<\/b> in NetBird Control/);
    assert.doesNotMatch(sent[0].html, /Open Networks/);
});

test('the alerts are on by default with no recipients, and recipients are kept as a clean list', () => {
    const { normSecurityConfig } = require('../lib/security');
    const defaults = normSecurityConfig({});
    assert.equal(defaults.overlapAlerts, true);
    assert.deepEqual(defaults.overlapEmails, []);
    const set = normSecurityConfig({ overlapAlerts: false, overlapEmails: ' A@Example.test, ,b@example.test,a@example.test' });
    assert.equal(set.overlapAlerts, false);
    assert.deepEqual(set.overlapEmails, ['a@example.test', 'b@example.test']);
});

function freshSecurity(updateSetting) {
    const core = require('../lib/core');
    const real = core.updateSetting;
    core.updateSetting = updateSetting;
    delete require.cache[require.resolve('../lib/security')];
    const security = require('../lib/security');
    return { security, restore: () => { core.updateSetting = real; delete require.cache[require.resolve('../lib/security')]; } };
}

test('a security save that fails leaves the recipients as they were', async () => {
    const { security, restore } = freshSecurity(async () => { throw new Error('database down'); });
    try {
        await assert.rejects(security.setSecurityConfig({ overlapEmails: 'new@example.test' }), /database down/);
        assert.deepEqual(security.getSecurityConfig().overlapEmails, []);
    } finally {
        restore();
    }
});

test('two security saves at the same time keep both changes', async () => {
    let saved = null;
    let queue = Promise.resolve();
    const rowLocked = (key, update) => {
        const turn = queue.then(async () => {
            await new Promise(resolve => setImmediate(resolve));
            saved = String(update(saved));
            return saved;
        });
        queue = turn.catch(() => { });
        return turn;
    };
    const { security, restore } = freshSecurity(rowLocked);
    try {
        await Promise.all([security.setSecurityConfig({ overlapAlerts: false }), security.setSecurityConfig({ retentionDays: 400 })]);
        const stored = JSON.parse(saved);
        assert.equal(stored.overlapAlerts, false);
        assert.equal(stored.retentionDays, 400);
        assert.equal(security.getSecurityConfig().overlapAlerts, false);
    } finally {
        restore();
    }
});

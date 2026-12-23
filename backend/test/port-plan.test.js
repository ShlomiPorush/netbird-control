const test = require('node:test');
const assert = require('node:assert/strict');
const { parseRecords, planPorts, planId, profileAccess, settlePending, policyBody, policyFingerprint } = require('../lib/port-plan');

const access = { sources: ['g-tech'], checks: ['pc-1'], enabled: true };
const networks = new Map([['n-farm', { id: 'n-farm', name: 'Farm' }], ['n-link', { id: 'n-link', name: 'Links' }]]);
const shared = { id: 'r-1', name: 'Farm IP', address: '203.0.113.10', type: 'host', networkId: 'n-farm', groups: [{ id: 'g-res' }] };
const rec = (port, over = {}) => ({ id: `vm-${port}`, name: `Server ${port}`, site: 'North', address: '203.0.113.10', port, ...over });
const own = (ports, over = {}) => ({ id: 'pol-own', ...policyBody({ address: '203.0.113.10', ports, resource: shared, access }), ...over });
const row = (over = {}) => ({ address: '203.0.113.10', resource_id: 'r-1', policy_id: 'pol-own', pending_ref: '', ...over });
const manual = (over = {}, rule = {}) => ({
    id: 'pol-manual', name: 'Manual', enabled: true, source_posture_checks: [],
    rules: [{ enabled: true, action: 'accept', protocol: 'tcp', ports: ['22'], sources: [{ id: 'g-admins' }], destinationResource: { id: 'r-1' }, ...rule }], ...over,
});
const bySite = (siteNetworks) => ({ bySite: true, siteNetworks, networkId: '' });
const plan = (over = {}) => planPorts({
    records: [rec(80)], issues: [], inventory: [shared], networks, policies: [], rows: [], created: [], access, target: bySite({ North: 'n-farm' }), ...over,
});

test('a source record without a usable address or port is reported, not opened', () => {
    const { records, issues } = parseRecords([
        rec(443), rec('all'), rec('8443'), rec(' ALL ', { id: 'vm-caps' }),
        rec(0), rec(65536), rec('443x'), rec(undefined), rec(1, { address: 'host.example.com' }), rec(1, { address: '203.0.113.300' }), rec(1, { address: '' }), {},
    ]);
    assert.deepEqual(records.map((r) => r.port), [443, 8443, 'all', 'all']);
    assert.deepEqual(issues.map((i) => [i.value, i.reason]), [
        ['203.0.113.10:0', "The port isn't valid."], ['203.0.113.10:65536', "The port isn't valid."], ['203.0.113.10:443x', "The port isn't valid."],
        ['203.0.113.10', 'The port is missing.'], ['host.example.com:1', 'The address is a hostname, not an IP address.'],
        ['203.0.113.300:1', "The address isn't a valid IPv4 address."], [':1', 'The address is missing.'], ['', 'The address is missing.'],
    ]);
});

test('a port that only converts to a number, or is not plain text, is refused', () => {
    const { records, issues } = parseRecords(['80.5', '8e1', '0x50', 80.5, ['all'], { port: 80 }, true].map((port) => rec(port)));
    assert.deepEqual([records, issues.length], [[], 7]);
});

test('all ports of an address go into one policy on the existing resource', () => {
    const p = plan({ records: [rec(8443), rec(80), rec(80, { id: 'vm-dup' })], policies: [manual()] });
    assert.equal(p.entries.length, 1);
    assert.deepEqual(p.entries[0].open, [80, 8443]);
    assert.equal(p.entries[0].resource.id, 'r-1');
    assert.equal(p.entries[0].writePolicy, true);
    assert.equal(p.issues.length, 0);
});

test('a policy that already matches is left alone, and drift is corrected', () => {
    assert.equal(plan({ policies: [own([80])], rows: [row()] }).entries[0].state, 'unchanged');
    for (const changed of [own([80], { enabled: false }), own([80], { source_posture_checks: [] }), own([80, 81])]) {
        assert.equal(plan({ policies: [changed], rows: [row()] }).entries[0].writePolicy, true);
    }
});

test('ports the source dropped are closed, and the last one removes the policy', () => {
    const some = plan({ policies: [own([80, 81])], rows: [row()] });
    assert.deepEqual(some.entries[0].close, [81]);
    const none = plan({ records: [rec(80, { address: '203.0.113.99' })], target: bySite({}), policies: [own([80, 81])], rows: [row()] });
    const gone = none.entries.find((e) => e.address === '203.0.113.10');
    assert.deepEqual([gone.removePolicy, gone.close], [true, [80, 81]]);
});

test('the close limit counts ports against what is open now', () => {
    const live = own([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const keep = (n) => Array.from({ length: n }, (_, i) => rec(i + 1));
    assert.equal(plan({ records: keep(8), policies: [live], rows: [row()] }).overLimit, false);
    assert.equal(plan({ records: keep(7), policies: [live], rows: [row()] }).overLimit, true);
    assert.equal(plan({ records: [rec('all')], policies: [live], rows: [row()] }).overLimit, false);
});

test('a policy left on another address is moved without counting as a close', () => {
    const edited = { ...shared, address: '203.0.113.77' };
    const p = plan({ inventory: [edited], policies: [own([80])], rows: [row()] });
    assert.equal(p.overLimit, false);
    assert.deepEqual(p.entries[0].create, { networkId: 'n-farm', name: 'Server 80' });
    assert.equal(p.entries[0].misplacedPolicyId, 'pol-own');
    const blocked = plan({ inventory: [edited], policies: [own([80])], rows: [row()], target: bySite({}) });
    assert.equal(blocked.entries[0].removePolicy, true);
    assert.equal(blocked.overLimit, false);
});

test('a whole address is not opened next to ports or a manual policy', () => {
    const mixed = plan({ records: [rec(80), rec('all', { id: 'vm-x' })] });
    assert.deepEqual(mixed.entries[0].open, [80]);
    assert.match(mixed.issues[0].reason, /port is missing/);
    for (const m of [manual(), manual({}, { destinationResource: undefined, destinations: [{ id: 'g-res' }] })]) {
        const p = plan({ records: [rec('all')], policies: [m] });
        assert.equal(p.entries[0].state, 'blocked');
        assert.equal(p.entries[0].writePolicy, undefined);
    }
    assert.deepEqual(plan({ records: [rec('all')], policies: [manual()], ignoredPolicy: (x) => x.id === 'pol-manual' }).entries[0].open, ['all']);
});

test('an address counts as already open only when the same people and devices really reach all of it', () => {
    const all = (over, rule) => manual(over, { protocol: 'all', ports: [], sources: [{ id: 'g-tech' }, { id: 'g-other' }], ...rule });
    const state = (m) => plan({ policies: [m] }).entries[0].state;
    assert.equal(state(all()), 'alreadyOpen');
    assert.equal(state(all({ source_posture_checks: ['pc-1'] })), 'alreadyOpen');
    for (const m of [
        all({ source_posture_checks: ['pc-2'] }), all({ enabled: false }), all({}, { enabled: false }), all({}, { action: 'drop' }),
        all({}, { sources: [{ id: 'g-other' }] }), all({ name: 'Temporary access #4' }), all({}, { protocol: 'tcp' }),
    ]) assert.equal(state(m), 'change');
});

test('a new address needs one mapped, existing, allowed network', () => {
    const at = (over, opts) => plan({ records: [rec(80, { address: '203.0.113.50', ...over })], inventory: [], ...opts });
    assert.deepEqual(at({}).entries[0].create, { networkId: 'n-farm', name: 'Server 80' });
    assert.match(at({ site: '' }).issues[0].reason, /gave no site/);
    assert.match(at({ site: 'South' }).issues[0].reason, /No network is set/);
    assert.match(at({}, { target: bySite({ North: 'n-gone' }) }).issues[0].reason, /no longer exists/);
    assert.match(at({}, { target: bySite({ North: 'n-link' }), linkNetworks: new Set(['n-link']) }).issues[0].reason, /launch links/);
    assert.equal(plan({ records: [rec(80, { site: '' })] }).issues.length, 0);
});

test('an address that exists twice is reported unless one is already in use here', () => {
    const twin = { ...shared, id: 'r-2', address: '203.0.113.10/32', networkId: 'n-link' };
    assert.equal(plan({ inventory: [shared, twin] }).entries[0].state, 'blocked');
    assert.equal(plan({ inventory: [shared, twin], policies: [own([80])], rows: [row()] }).entries[0].state, 'unchanged');
});

test('a created resource is removed only when its address is gone and nothing uses it', () => {
    const created = [{ resource_id: 'r-1', network_id: 'n-farm', address: '203.0.113.10' }];
    const away = { records: [rec(80, { address: '203.0.113.99' })], target: bySite({}), created, policies: [own([80])], rows: [row()] };
    assert.deepEqual(plan(away).removeResources.map((r) => r.id), ['r-1']);
    assert.deepEqual(plan({ created }).removeResources, []);
    for (const m of [manual(), manual({}, { destinationResource: undefined, sourceResource: { id: 'r-1' } }), manual({}, { destinationResource: undefined, destinations: ['g-res'] })]) {
        assert.deepEqual(plan({ ...away, policies: [own([80]), m] }).removeResources, []);
    }
});

test('the profile policy gives people, checks and state, and anything unexpected is refused', () => {
    const policy = (over = {}, rule = {}) => ({ id: 'p', enabled: true, source_posture_checks: ['pc-1'], rules: [{ enabled: true, sources: [{ id: 'g-tech' }], destinations: [{ id: 'g-dest' }], ...rule }], ...over });
    assert.deepEqual(profileAccess(policy(), 'g-dest'), { sources: ['g-tech'], checks: ['pc-1'], enabled: true });
    assert.equal(profileAccess(policy({ enabled: false }), 'g-dest').enabled, false);
    assert.equal(profileAccess(policy({}, { enabled: false }), 'g-dest').enabled, false);
    for (const bad of [undefined, policy({ rules: [] }), policy({}, { sources: [] }), policy({}, { destinations: ['g-x'] }), policy({}, { action: 'drop' })]) {
        assert.throws(() => profileAccess(bad, 'g-dest'));
    }
});

test('a policy whose create answer was lost is found by its name and content', () => {
    const now = Date.now();
    const found = { ...own([80]), id: 'pol-9' };
    const pending = row({ policy_id: '', pending_ref: policyFingerprint(found), pending_at: new Date(now - 60000) });
    assert.equal(settlePending([pending], [found], now)[0].policy_id, 'pol-9');
    assert.equal(settlePending([pending], [], now)[0].unresolved, true);
    assert.equal(settlePending([pending], [], now + 10 * 60000)[0].pending_ref, '');
    assert.equal(settlePending([pending], [found, { ...found, id: 'copy' }], now)[0].unresolved, true);
    const otherPeople = { ...found, rules: [{ ...found.rules[0], sources: ['g-admins'] }] };
    for (const other of [otherPeople, own([80, 81]), { ...found, name: 'Mine' }]) assert.equal(settlePending([pending], [other], now)[0].unresolved, true);
    assert.equal(settlePending([pending, row({ address: '203.0.113.11', policy_id: 'pol-9' })], [found], now)[0].unresolved, true);
});

test('without a site field every new address goes to one network', () => {
    const target = { bySite: false, siteNetworks: {}, networkId: 'n-farm' };
    const at = (over) => plan({ records: [rec(80, { site: '' })], inventory: [], ...over }).entries[0];
    assert.equal(at({ target }).create.networkId, 'n-farm');
    for (const networkId of ['', 'n-gone', 'n-link']) assert.equal(at({ target: { ...target, networkId }, linkNetworks: new Set(['n-link']) }).state, 'blocked');
});

const keep = (over) => plan({ keepOpen: true, policies: [own([80, 81])], rows: [row({ server_names: { 80: 'Web', 81: 'Mail' } })], ...over });

test('leave open keeps the ports of entries that disappeared, and still opens new ones', () => {
    const [entry] = keep({ records: [rec(80), rec(82)] }).entries;
    assert.deepEqual([entry.ports, entry.open, entry.close], [[80, 81, 82], [82], []]);
    assert.deepEqual(entry.serverNames, { 80: 'Server 80', 81: 'Mail', 82: 'Server 82' });
    const same = { records: [rec(80), rec(81)], policies: [own(['all'])] };
    assert.deepEqual(keep(same).entries.map((e) => [e.state, e.ports, e.open, e.close]), [['unchanged', ['all'], [], []]]);
});

test('leave open keeps an address that left the list, with its resource, and follows the profile', () => {
    const away = { records: [rec(80, { address: '203.0.113.99' })], created: [{ resource_id: 'r-1', network_id: 'n-farm', address: '203.0.113.10' }] };
    const gone = (over) => { const p = keep({ ...away, ...over }); return { ...p, entry: p.entries.find((e) => e.address === '203.0.113.10') }; };
    const kept = gone();
    assert.deepEqual([kept.entry.state, kept.entry.rename, kept.removeResources, kept.closeUnits], ['unchanged', '', [], 0]);
    assert.equal(gone({ access: { ...access, enabled: false } }).entry.writePolicy, true);
    assert.equal(gone({ inventory: [] }).entry.removePolicy, true);
});

test('leave open never widens a rule that is not TCP ports', () => {
    for (const over of [{ protocol: 'icmp', ports: [] }, { protocol: 'udp' }, { protocol: 'tcp', ports: [] }, { action: 'drop' }]) {
        const policy = own([80, 81]);
        const edited = { ...policy, rules: [{ ...policy.rules[0], ...over }] };
        assert.deepEqual(keep({ policies: [edited] }).entries[0].ports, [80]);
    }
});

test('leave open keeps a rule added for the same people and resource, and never opens a rule of others', () => {
    const policy = own([80]);
    const portsWith = (rules) => keep({ records: [rec(80, { address: '203.0.113.99' })], policies: [{ ...policy, rules }] }).entries.find((e) => e.address === '203.0.113.10').ports;
    const withRule = (over) => {
        const added = { ...policy.rules[0], ports: ['22'], ...over };
        const kept = portsWith([...policy.rules, added]);
        assert.deepEqual(portsWith([added, ...policy.rules]), kept);
        return kept;
    };
    assert.deepEqual(portsWith([{ ...policy.rules[0], ports: ['22', '80'], sources: [{ id: 'g-admins' }] }]), [80]);
    assert.deepEqual(withRule({}), [22, 80]);
    for (const other of [{ destinationResource: { id: 'r-2' } }, { sources: [{ id: 'g-admins' }] }, { enabled: false }]) assert.deepEqual(withRule(other), [80]);
});

test('an every-port policy does not move onto an address that has a manual policy', () => {
    const edited = { ...shared, address: '203.0.113.77' };
    const target = { ...shared, id: 'r-2', groups: [] };
    const p = plan({
        records: [rec('all')], inventory: [edited, target], rows: [row()],
        policies: [own(['all']), manual({}, { destinationResource: { id: 'r-2' } })],
    });
    assert.deepEqual([p.entries[0].state, p.entries[0].writePolicy, p.entries[0].removePolicy], ['blocked', undefined, true]);
});

test('a refused new address closes a policy left elsewhere and counts it', () => {
    const p = plan({ inventory: [{ ...shared, address: '203.0.113.77' }], policies: [own([80])], rows: [row()], refusedAddresses: new Map([['203.0.113.10', 'Blocked.']]) });
    assert.deepEqual([p.entries[0].state, p.entries[0].close, p.entries[0].removePolicy], ['blocked', [80], true]);
    assert.equal(p.issues[0].reason, 'Blocked.');
});

test('a created resource stays while the policy of its address is unconfirmed', () => {
    const created = [{ resource_id: 'r-1', network_id: 'n-farm', address: '203.0.113.10' }];
    const away = { records: [rec(80, { address: '203.0.113.99' })], created };
    assert.deepEqual(plan({ ...away, rows: [row({ unresolved: true })] }).removeResources, []);
    assert.equal(plan({ ...away, rows: [] }).removeResources.length, 1);
});

test('an unconfirmed policy of an address that left the list is reported', () => {
    const p = plan({ records: [rec(80, { address: '203.0.113.99' })], rows: [row({ unresolved: true })], target: bySite({ North: 'n-farm' }) });
    assert.deepEqual(p.issues.map((i) => i.value), ['203.0.113.10']);
});

test('the reviewed plan id ignores the order of the source and follows the name of a new resource', () => {
    const source = (list) => parseRecords(list).records;
    const id = (list) => planId(plan({ records: source(list), inventory: [] }), access);
    const list = [rec(80), rec(81), rec(82, { address: '203.0.113.11' })];
    assert.equal(id(list), id([...list].reverse()));
    assert.notEqual(id([rec(80)]), id([rec(80, { name: 'Renamed' })]));
});

test('the reviewed plan id changes with any change it would make', () => {
    const id = (over, a = access) => planId(plan({ ...over, access: a }), a);
    assert.equal(id({}), id({}));
    assert.notEqual(id({}), id({ records: [rec(81)] }));
    const named = { rows: [row()], created: [{ resource_id: 'r-1', network_id: 'n-farm', address: '203.0.113.10' }] };
    assert.notEqual(id({ ...named, policies: [own([80])] }), id({ ...named, policies: [own([80], { enabled: false })] }));
    assert.notEqual(id({}), id({}, { ...access, sources: ['g-x'] }));
    assert.notEqual(id({}), id({}, { ...access, enabled: false }));
});

test('a new resource takes the name of its server, and stays unique', () => {
    const nameOf = (records, inventory = []) => plan({ records, inventory }).entries.map((e) => e.create.name);
    assert.deepEqual(nameOf([rec(80, { name: 'Web' }), rec(81, { name: 'Web' })]), ['Web']);
    assert.deepEqual(nameOf([rec(80), rec(81)]), ['203.0.113.10']);
    assert.deepEqual(nameOf([rec(80, { name: '' })]), ['vm-80']);
    assert.deepEqual(nameOf([rec(80, { name: 'Web' }), rec(80, { name: 'Web', address: '203.0.113.11' })]), ['Web', 'Web (203.0.113.11)']);
    assert.deepEqual(nameOf([rec(80, { name: 'Web' })], [{ ...shared, id: 'r-9', name: 'web', address: '203.0.113.99' }]), ['Web (203.0.113.10)']);
});

test('only a created resource with one server is renamed', () => {
    const created = [{ resource_id: 'r-1', network_id: 'n-farm', address: '203.0.113.10' }];
    const rename = (over) => plan({ policies: [own([80])], rows: [row()], created, ...over }).entries[0].rename;
    assert.equal(rename({}), 'Server 80');
    assert.equal(rename({ created: [] }), '');
    assert.equal(rename({ records: [rec(80), rec(81)] }), '');
    assert.equal(rename({ inventory: [{ ...shared, name: 'Server 80' }] }), '');
});

test('servers that share a port are both named', () => {
    assert.deepEqual(plan({ records: [rec(80, { name: 'B' }), rec(80, { name: 'A' }), rec(81)] }).entries[0].serverNames, { 80: 'A, B', 81: 'Server 81' });
});

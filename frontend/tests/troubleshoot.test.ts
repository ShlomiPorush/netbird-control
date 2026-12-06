import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_HOSTS, NO_DEVICE_OPTION, addressWithoutPort, allChecks, browserChecks, deviceOptions, diagKey, isWindowsOs, markStepDone,
  matchSummary, preselectedPeer, problemRows, progressPercent, requestLinkFor, runSteps, stepText, stunCheck, verdictFor,
  type StunAttempt,
} from '../src/lib/troubleshootView.ts';
import type { DeviceDiagnosis, DiagCheck, Peer, TargetDiagnosis } from '../src/lib/types.ts';

const peer = (patch: Partial<Peer>): Peer => ({ id: 'p', name: 'Peer', connected: true, ...patch } as Peer);

const check = (key: string, status: DiagCheck['status'], detail = `${key} detail`): DiagCheck => ({ key, label: key, status, detail });

const verdictOf = (checks: DiagCheck[], patch: Partial<Parameters<typeof verdictFor>[0]> = {}) =>
  verdictFor({ checks, loginExpired: false, requestLink: '/request-access?x=1', canAddResource: false, ...patch });

test('the checked address key ignores case and surrounding spaces', () => {
  assert.equal(diagKey('p1', '  Host.Example:443 '), 'p1|host.example:443');
});

test('the address added as a resource drops a trailing port only', () => {
  assert.equal(addressWithoutPort(' 10.0.0.5:8080 '), '10.0.0.5');
  assert.equal(addressWithoutPort('db.internal'), 'db.internal');
  assert.equal(addressWithoutPort('db.internal:http'), 'db.internal:http');
  assert.equal(addressWithoutPort(':443'), ':443');
  assert.equal(addressWithoutPort('host:123456'), 'host:123456');
});

test('the script download is offered only for Windows devices', () => {
  assert.equal(isWindowsOs('Windows 11 Pro'), true);
  assert.equal(isWindowsOs('macOS 14'), false);
  assert.equal(isWindowsOs(undefined), false);
});

test('device options put the viewer devices first, grouped only when both kinds exist', () => {
  const peers = [
    peer({ id: 'b', name: 'beta', user_id: 'other', owner_name: 'Dana', ip: '100.1.0.2' }),
    peer({ id: 's', name: 'srv', kind: 'server', ip: '100.1.0.9', connected: false }),
    peer({ id: 'm2', name: 'zulu', user_id: 'idp|u1' }),
    peer({ id: 'm1', name: 'alpha', owner_email: 'Me@Example.com' }),
  ];
  const opts = deviceOptions(peers, { email: 'me@example.com', user_id: 'u1' });
  assert.deepEqual(opts[0], NO_DEVICE_OPTION);
  assert.deepEqual(opts.slice(1).map((o) => [o.value, o.group]), [
    ['m1', 'My Devices'], ['m2', 'My Devices'], ['b', 'All Other Devices'], ['s', 'All Other Devices'],
  ]);
  const srv = opts.find((o) => o.value === 's')!;
  assert.equal(srv.label, 'srv (offline)');
  assert.equal(srv.subtitle, 'Server · 100.1.0.9');
  assert.equal(opts.find((o) => o.value === 'b')!.subtitle, 'Dana · 100.1.0.2');
  assert.equal(opts.find((o) => o.value === 'm2')!.subtitle, 'No owner');

  const flat = deviceOptions([peers[0], peers[1]], { email: 'me@example.com', user_id: 'u1' });
  assert.ok(flat.every((o) => !o.group));
  assert.deepEqual(flat.map((o) => o.value), ['', 'b', 's']);
});

test('preselection prefers the linked peer, then a single IP match, then the only device', () => {
  const peers = [{ id: 'a' }, { id: 'b' }];
  assert.equal(preselectedPeer('b', peers, [{ id: 'a' }]), 'b');
  assert.equal(preselectedPeer('gone', peers, [{ id: 'a' }]), 'a');
  assert.equal(preselectedPeer(null, peers, [{ id: 'a' }, { id: 'b' }]), null);
  assert.equal(preselectedPeer(null, [{ id: 'only' }], undefined), 'only');
  assert.equal(preselectedPeer(null, peers, undefined), null);
});

test('the IP match note shows two devices and counts the rest', () => {
  assert.equal(matchSummary(undefined), null);
  assert.equal(matchSummary({ ip: '1.2.3.4', matches: [] }), null);
  const m = matchSummary({ ip: '1.2.3.4', matches: ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id, connected: true, os: '' })) })!;
  assert.deepEqual(m.shown.map((x) => x.id), ['a', 'b']);
  assert.equal(m.more, 2);
});

test('run steps list the target only when one was given and progress never shows empty', () => {
  const steps = runSteps('laptop', DEFAULT_HOSTS, '');
  assert.deepEqual(steps.map((s) => s.key), ['device', 'mgmt', 'signal', 'stun']);
  assert.equal(steps[1].label, 'Management server - api.netbird.io');
  assert.equal(stepText(steps[0]), 'Checking Device state - laptop (server view)…');
  const withTarget = runSteps('laptop', DEFAULT_HOSTS, 'db');
  assert.equal(withTarget.at(-1)!.label, 'Access path - db');
  assert.equal(progressPercent(withTarget), 6);
  const half = markStepDone(markStepDone(steps, 'mgmt'), 'stun');
  assert.equal(progressPercent(half), 50);
  assert.equal(stepText(half[1]), 'Management server - api.netbird.io');
});

const attempt = (port: number, patch: Partial<StunAttempt> = {}): StunAttempt => ({ port, ok: false, gathered: false, ...patch });

test('STUN passes on any NetBird port and notes when 3478 was not the one', () => {
  const pass = stunCheck([attempt(3478), attempt(443, { ok: true, ms: 40, publicIp: '5.6.7.8', gathered: true })], { ok: true, gathered: true }, 'stun.netbird.io');
  assert.equal(pass.status, 'PASS');
  assert.equal(pass.detail, 'Binding response on UDP 443 (40 ms) - public IP 5.6.7.8. Port 3478 did not answer - fine, NetBird also uses 80/443/5555');
  const on3478 = stunCheck([attempt(3478, { ok: true, ms: 12, gathered: true })], { ok: false, gathered: false }, 'stun.netbird.io');
  assert.equal(on3478.detail, 'Binding response on UDP 3478 (12 ms)');
});

test('STUN failure separates NetBird blocked, all UDP blocked and WebRTC blocked', () => {
  const nbBlocked = stunCheck([attempt(3478, { gathered: true })], { ok: true, gathered: true }, 'stun.example');
  assert.equal(nbBlocked.status, 'WARN');
  assert.match(nbBlocked.detail, /^stun\.example did not answer on any port/);
  const udpBlocked = stunCheck([attempt(3478, { gathered: true })], { ok: false, gathered: false }, 'stun.example');
  assert.match(udpBlocked.detail, /^No response from ANY STUN server/);
  const refGathered = stunCheck([attempt(3478)], { ok: false, gathered: true }, 'stun.example');
  assert.match(refGathered.detail, /^No response from ANY STUN server/);
  const webrtc = stunCheck([attempt(3478)], { ok: false, gathered: false }, 'stun.example');
  assert.match(webrtc.detail, /^WebRTC produced no candidates at all/);
});

test('browser checks report each server as reached or blocked', () => {
  const stun = check('b-stun', 'PASS');
  const rows = browserChecks(DEFAULT_HOSTS, { ok: true, ms: 30 }, { ok: false }, stun);
  assert.deepEqual(rows.map((r) => [r.key, r.status]), [['b-mgmt', 'PASS'], ['b-signal', 'FAIL'], ['b-stun', 'PASS']]);
  assert.equal(rows[0].detail, 'Reached api.netbird.io over HTTPS (30 ms) from this browser');
  assert.equal(rows[1].detail, 'Could not reach signal.netbird.io:443 from this network - a firewall or proxy here is blocking it');
});

test('verdict details list failures before warnings, at most six', () => {
  const device = { checks: [check('w1', 'WARN'), check('f1', 'FAIL')] } as DeviceDiagnosis;
  const target = { target: null, findings: [check('f2', 'FAIL'), check('ok', 'PASS'), ...['a', 'b', 'c', 'd'].map((k) => check(k, 'WARN'))] } as TargetDiagnosis;
  const checks = allChecks(device, [check('i', 'INFO')], target);
  assert.equal(checks.length, 9);
  assert.deepEqual(problemRows(checks).map((c) => c.key), ['f1', 'f2', 'w1', 'a', 'b', 'c']);
});

test('the Request Access link carries the resolved target, else the chosen one', () => {
  const chosen = { type: 'network' as const, id: 'n1', name: 'Office' };
  const resolved = { target: { type: 'resource', id: 'r1', name: 'DB', networkId: 'n1', resourceType: 'host' }, findings: [] } as TargetDiagnosis;
  assert.equal(requestLinkFor(chosen, resolved), '/request-access?type=resource&id=r1&name=DB&networkId=n1&resourceType=host');
  assert.equal(requestLinkFor(chosen, { target: null, findings: [] }), '/request-access?type=network&id=n1&name=Office');
  assert.equal(requestLinkFor(null, null), '/request-access');
});

test('verdict rules apply in order, most fundamental first', () => {
  const compliance = verdictOf([check('policy', 'FAIL'), check('connection', 'FAIL'), check('compliance', 'FAIL')]);
  assert.equal(compliance.headline, 'Your device is blocked by the organization\'s security checks.');
  assert.deepEqual(compliance.button, { label: 'Request a Bypass', to: '/request-access' });

  assert.equal(verdictOf([check('connection', 'FAIL')], { loginExpired: true }).headline, 'Your device is signed out of NetBird.');
  assert.equal(verdictOf([check('connection', 'FAIL'), check('target', 'FAIL')]).headline, 'Your device is not connected to NetBird.');
  assert.equal(verdictOf([check('target', 'FAIL'), check('coverage', 'FAIL')]).headline, 'The target you checked is disabled or no longer exists.');
  assert.equal(verdictOf([check('routers', 'FAIL'), check('policy', 'FAIL')]).headline, 'The problem is on the server side - not your device.');

  const policy = verdictOf([check('policy', 'FAIL'), check('b-mgmt', 'FAIL')]);
  assert.equal(policy.headline, 'You do not have permission to reach this target.');
  assert.deepEqual(policy.button, { label: 'Request Access', to: '/request-access?x=1' });
  assert.equal(verdictOf([check('port', 'FAIL')]).button?.to, '/request-access?x=1');
  assert.equal(verdictOf([check('route', 'FAIL'), check('b-signal', 'FAIL')]).headline, 'Your device does not receive this route.');
  assert.equal(verdictOf([check('b-signal', 'FAIL'), check('exitnode', 'INFO')]).headline, 'The network you are browsing from is blocking NetBird.');
});

test('a coverage failure says whether the address can be added here', () => {
  const addable = verdictOf([check('coverage', 'FAIL')], { canAddResource: true });
  assert.equal(addable.coverage, true);
  assert.match(addable.todo, /you can add it as a resource below\.$/);
  assert.match(verdictOf([check('coverage', 'FAIL')]).todo, /ask your admin to add it as a resource\.$/);
});

test('without failures the exit node note wins over warnings, then the first warning, then all clear', () => {
  const exit = verdictOf([check('w', 'WARN'), check('exitnode', 'INFO', 'Exit node: office-gw')]);
  assert.equal(exit.tone, 'ok');
  assert.match(exit.todo, /Exit node: office-gw\.\)$/);
  const warn = verdictOf([check('pass', 'PASS'), check('w1', 'WARN', 'first'), check('w2', 'WARN', 'second')]);
  assert.deepEqual([warn.tone, warn.todo], ['warn', 'first']);
  const ok = verdictOf([check('pass', 'PASS')]);
  assert.deepEqual([ok.tone, ok.headline], ['ok', 'Everything looks good.']);
});

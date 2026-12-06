import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  authLabel, committedFields, isValidPort, portsText, sameCheck, toParams, verdictLabel, verdictRank, whoSummary, whoUserMatches,
} from '../src/lib/accessCheck.ts';
import type { AccessVerdict, WhoAuthorizedUser } from '../src/lib/types.ts';

test('a target value becomes query params, and the port is kept only for TCP and UDP', () => {
  assert.deepEqual(toParams('resource:abc', 'tcp', '443'), { type: 'resource', id: 'abc', protocol: 'tcp', port: '443' });
  assert.deepEqual(toParams('network:n:1', 'icmp', '443'), { type: 'network', id: 'n:1', protocol: 'icmp', port: '' });
  assert.deepEqual(toParams('resource:abc', 'bogus', '22'), { type: 'resource', id: 'abc', protocol: 'any', port: '' });
  assert.equal(toParams('group:abc', 'any', ''), null);
  assert.equal(toParams(':abc', 'any', ''), null);
  assert.equal(toParams('', 'any', ''), null);
});

test('ports from 1 to 65535 or empty are valid', () => {
  for (const p of ['', '1', '443', '65535']) assert.ok(isValidPort(p), p);
  for (const p of ['0', '65536', '123456', 'ssh', '-1', '8080x']) assert.ok(!isValidPort(p), p);
});

test('a check with unchanged values is detected so it refetches instead of changing the URL', () => {
  const current = { user: 'u1', target: 'resource:r', protocol: 'any', port: '' };
  assert.ok(sameCheck(committedFields({ ...current, port: '22' }), current, 'user'));
  assert.ok(!sameCheck(committedFields({ ...current, user: 'u2' }), current, 'user'));
  assert.ok(sameCheck(committedFields({ ...current, user: 'u2' }), current, 'who'));
  assert.ok(!sameCheck(committedFields({ ...current, protocol: 'tcp', port: '22' }), current, 'user'));
  assert.deepEqual(committedFields({ user: 'u', target: 't', protocol: 'udp', port: '53' }), { user: 'u', target: 't', protocol: 'udp', port: '53' });
});

test('port-blocked answers without a port speak of the protocol', () => {
  assert.equal(authLabel('port_blocked', { protocol: 'icmp', port: null }), 'Not Authorized For This Protocol');
  assert.equal(authLabel('port_blocked', { protocol: 'tcp', port: 22 }), 'Not Authorized On This Port');
  assert.equal(verdictLabel('port_blocked', { protocol: 'icmp', port: null }), 'Not For This Protocol');
  assert.equal(verdictLabel('cannot_connect'), 'Cannot Connect');
});

test('the result column sorts from the strongest access to none', () => {
  const order: AccessVerdict[] = ['denied', 'granted', 'cannot_determine', 'partial'];
  assert.deepEqual([...order].sort((a, b) => verdictRank(a) - verdictRank(b)), ['granted', 'partial', 'cannot_determine', 'denied']);
});

test('ports describe all traffic, specific protocols or nothing', () => {
  assert.equal(portsText({ tcp: 'all', udp: 'all', icmp: true }), 'All traffic');
  assert.equal(portsText({ tcp: '22, 443', udp: '', icmp: true }), 'TCP 22, 443 · ICMP');
  assert.equal(portsText({ tcp: '', udp: '', icmp: false }), 'Nothing');
  assert.equal(portsText(undefined), '');
});

function who(id: string, verdict: AccessVerdict): WhoAuthorizedUser {
  return {
    user: { id, name: `User ${id}`, email: `${id}@example.com`, blocked: false },
    verdict,
    resources: [{ resource: { id: 'r', name: 'Files', address: '10.0.0.5', network: null }, verdict, policies: ['Office Policy'], via: ['Staff'] }],
  };
}

test('the Who Has Access headline counts authorized users and explains the rest', () => {
  const q = { protocol: 'tcp' as const, port: 22 };
  const s = whoSummary([who('a', 'granted'), who('b', 'partial'), who('c', 'conditional'), who('d', 'port_blocked')], q);
  assert.equal(s.tone, 'green');
  assert.equal(s.title, '2 Users Authorized');
  assert.deepEqual(s.lines, [
    '1 of them is authorized for only part of it.',
    '1 more is authorized only for a device that passes posture checks.',
    '1 more is authorized for it, but not for TCP port 22.',
  ]);
  assert.deepEqual(whoSummary([who('c', 'conditional')], q), { tone: 'amber', title: '1 User Authorized If Posture Checks Pass', lines: [] });
  assert.equal(whoSummary([], q).title, 'No User Authorized');
  assert.equal(whoSummary([], q).tone, 'red');
});

test('Who Has Access search matches the user, resource and policy', () => {
  const u = who('a', 'granted');
  assert.ok(whoUserMatches(u, 'a@example'));
  assert.ok(whoUserMatches(u, 'files'));
  assert.ok(whoUserMatches(u, 'office policy'));
  assert.ok(!whoUserMatches(u, 'printer'));
});

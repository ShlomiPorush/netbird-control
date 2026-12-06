import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applySecretEdit, buildCreateInput, groupIds, groupsForIds, buildEditPatch, clusterForDomain, composeDomain, defaultBaseDomain, draftFromStored,
  editBaseline, emptyProtection, exposeConfirm, nextRuleId, protectionConfirm, ruleError, rulesFromAccess, rulesHaveErrors,
  rulesToAccess, takenPaths, targetDestination, targetFormError, updateRule, type EditForm, type TargetDraft,
} from '../src/lib/proxyEditor.ts';
import type { EditableProxyService, ProxyDomain } from '../src/lib/types.ts';
import { randomBytes, randomInt } from 'node:crypto';

const oneTimeSecret = () => randomBytes(12).toString('hex');
const oneTimePin = () => String(randomInt(0, 1_000_000)).padStart(6, '0');

const service = (over: Partial<EditableProxyService> = {}): EditableProxyService => ({
  id: 'svc-1', name: 'wiki', domain: 'wiki.example.com', mode: 'http', cluster: 'eu.proxy.example.com', enabled: true, listenPort: 0,
  private: false, passHostHeader: false, rewriteRedirects: false, accessGroups: ['g-admins'],
  targets: [
    { target_type: 'subnet', target_id: 'res-subnet', host: '10.1.0.7', port: 8080, protocol: 'http', path: '', enabled: true, direct: false },
    { target_type: 'peer', target_id: 'peer-1', host: '100.64.0.9', port: 80, protocol: 'http', path: '/api', enabled: true, direct: true },
    { target_type: 'host', target_id: 'res-host', host: '', port: 443, protocol: 'https', path: '/docs', enabled: false, direct: false, skipTlsVerify: true, preservePath: true, accessAction: 'block' },
  ],
  auth: {
    password: { enabled: true }, pin: { enabled: false }, sso: { enabled: true, groups: ['g-eng', 'g-support'] },
    link: { enabled: false }, headers: [{ enabled: true, header: 'X-Key' }, { enabled: true, header: 'X-Key' }],
  },
  access: { allowedCidrs: ['10.0.0.5', '2001:db8::1/128', '2001:db8::/32'], blockedCidrs: ['203.0.113.9/32'], allowedCountries: ['IL'], blockedCountries: [], crowdsec: 'observe' },
  ...over,
});

const formOf = (base: ReturnType<typeof editBaseline>): EditForm => ({
  name: base.service.name,
  enabled: base.service.enabled,
  targets: base.targets.map((t) => ({ ...t })),
  protection: structuredClone(base.protection),
  passHostHeader: !!base.service.passHostHeader,
  rewriteRedirects: !!base.service.rewriteRedirects,
});

test('an edit that changes nothing sends no section at all', () => {
  const base = editBaseline(service());
  const { patch, changed } = buildEditPatch(base, formOf(base));
  assert.equal(changed, false);
  assert.deepEqual(patch, { domain: 'wiki.example.com' });
});

test('a rename sends only the name, so NetBird keeps the stored targets, auth, groups and rules', () => {
  const base = editBaseline(service());
  const form = { ...formOf(base), name: '  Team Wiki ' };
  const { patch, changed } = buildEditPatch(base, form);
  assert.equal(changed, true);
  assert.deepEqual(patch, { domain: 'wiki.example.com', name: 'Team Wiki' });
});

test('target labels that arrive late do not count as a target change', () => {
  const base = editBaseline(service());
  const form = formOf(base);
  form.targets = form.targets.map((t) => ({ ...t, refLabel: `label of ${t.refId}`, os: 'linux' }));
  assert.equal(buildEditPatch(base, form).patch.targets, undefined);
});

test('editing one target sends the list with the stored subnet host and direct upstream of the others unchanged', () => {
  const base = editBaseline(service());
  const form = formOf(base);
  form.targets[2] = { ...form.targets[2], port: '8443' };
  const { patch } = buildEditPatch(base, form);
  assert.deepEqual(patch.targets, [
    { type: 'subnet', target_type: 'subnet', id: 'res-subnet', host: '10.1.0.7', port: 8080, protocol: 'http', enabled: true },
    { type: 'peer', target_type: 'peer', id: 'peer-1', host: '100.64.0.9', direct: true, port: 80, protocol: 'http', path: '/api', enabled: true },
    { type: 'host', target_type: 'host', id: 'res-host', port: 8443, protocol: 'https', path: '/docs', enabled: false, skipTlsVerify: true, preservePath: true, accessAction: 'block' },
  ]);
  assert.equal(patch.auth, undefined);
  assert.equal(patch.access, undefined);
  assert.equal(patch.accessGroups, undefined);
  assert.equal(patch.private, undefined);
});

test('a stored peer with direct upstream keeps its type instead of becoming a cluster target', () => {
  const d = draftFromStored(service().targets[1], 'eu.proxy.example.com');
  assert.equal(d.kind, 'peer');
  assert.equal(d.targetType, 'peer');
  assert.deepEqual(d.stored, { host: '100.64.0.9', direct: true });
  assert.equal(d.resolvedHost, '100.64.0.9');
});

test('a re-picked target carries no stored host or direct upstream', () => {
  const base = editBaseline(service());
  const form = formOf(base);
  const { stored: _stored, ...rest } = form.targets[0];
  form.targets[0] = { ...rest, kind: 'resource', targetType: 'host', refId: 'res-other', resolvedHost: '' } as TargetDraft;
  const sent = buildEditPatch(base, form).patch.targets!;
  assert.deepEqual(sent[0], { type: 'host', target_type: 'host', id: 'res-other', port: 8080, protocol: 'http', enabled: true });
});

test('a TCP, UDP or TLS edit never sends targets, auth, groups or the HTTP options', () => {
  const base = editBaseline(service({ mode: 'tcp', listenPort: 2222 }));
  const form = formOf(base);
  form.targets[0] = { ...form.targets[0], port: '9999' };
  form.passHostHeader = true;
  form.protection.isPrivate = true;
  form.protection.password = { enabled: false };
  form.enabled = false;
  form.protection.rules = form.protection.rules.filter((r) => r.type !== 'country');
  const { patch } = buildEditPatch(base, form);
  assert.deepEqual(Object.keys(patch).sort(), ['access', 'domain', 'enabled']);
  assert.deepEqual(patch.access!.allowedCountries, []);
});

test('blank secrets keep the stored values, so an untouched auth section is left out', () => {
  const base = editBaseline(service());
  const form = formOf(base);
  form.protection.password = applySecretEdit(form.protection.password, { enabled: true });
  assert.equal(buildEditPatch(base, form).patch.auth, undefined);
});

test('a new password is sent alone, without the SSO groups or the headers', () => {
  const base = editBaseline(service());
  const form = formOf(base);
  const typed = oneTimeSecret();
  form.protection.password = applySecretEdit(form.protection.password, { enabled: true, value: typed });
  assert.deepEqual(buildEditPatch(base, form).patch.auth, { password: { enabled: true, value: typed } });
});

test('headers are kept by name and order, and only the typed value is sent', () => {
  const base = editBaseline(service());
  const form = formOf(base);
  const typed = oneTimeSecret();
  form.protection.headers = form.protection.headers.map((h, i) => (i === 1 ? { ...h, value: typed } : h));
  assert.deepEqual(buildEditPatch(base, form).patch.auth, {
    headers: [{ enabled: true, header: 'X-Key' }, { enabled: true, header: 'X-Key', value: typed }],
  });
});

test('SSO groups in another order are no change; turning NetBird-Only on sends private with its groups', () => {
  const base = editBaseline(service());
  const form = formOf(base);
  form.protection.sso = { enabled: true, groups: ['g-support', 'g-eng'] };
  assert.equal(buildEditPatch(base, form).patch.auth, undefined);
  form.protection.isPrivate = true;
  const { patch } = buildEditPatch(base, form);
  assert.equal(patch.private, true);
  assert.deepEqual(patch.accessGroups, ['g-admins']);
});

test('stored rules go back exactly as stored, also after only the action changed', () => {
  const s = service();
  const base = editBaseline(s);
  const form = formOf(base);
  form.protection.rules = form.protection.rules.map((r) => (r.raw === '10.0.0.5' ? updateRule(r, { action: 'block' }) : r));
  const { patch } = buildEditPatch(base, form);
  assert.deepEqual(patch.access, {
    allowedCidrs: ['2001:db8::1/128', '2001:db8::/32'], blockedCidrs: ['10.0.0.5', '203.0.113.9/32'],
    allowedCountries: ['IL'], blockedCountries: [], crowdsec: 'observe',
  });
});

test('stored rules read back with their family: IPv6 single addresses as IPs, ranges as CIDRs', () => {
  const rules = rulesFromAccess(service().access);
  assert.deepEqual(rules.map((r) => [r.action, r.type, r.value]), [
    ['allow', 'country', 'IL'],
    ['allow', 'ip', '10.0.0.5'],
    ['allow', 'ip', '2001:db8::1'],
    ['allow', 'cidr', '2001:db8::/32'],
    ['block', 'ip', '203.0.113.9'],
  ]);
});

test('a typed single address becomes a CIDR of its own family', () => {
  const rules = [
    { id: nextRuleId(), action: 'allow' as const, type: 'ip' as const, value: '2001:db8::7' },
    { id: nextRuleId(), action: 'allow' as const, type: 'ip' as const, value: ' 85.203.15.42 ' },
    { id: nextRuleId(), action: 'block' as const, type: 'cidr' as const, value: '2001:db8::/48' },
    { id: nextRuleId(), action: 'block' as const, type: 'country' as const, value: 'de' },
    { id: nextRuleId(), action: 'block' as const, type: 'ip' as const, value: '  ' },
  ];
  assert.deepEqual(rulesToAccess(rules, 'enforce'), {
    allowedCidrs: ['2001:db8::7/128', '85.203.15.42/32'], blockedCidrs: ['2001:db8::/48'],
    allowedCountries: [], blockedCountries: ['DE'], crowdsec: 'enforce',
  });
});

test('rule validation accepts every address and range NetBird accepts and checks only edited rows', () => {
  const row = (type: 'ip' | 'cidr', value: string) => ({ id: nextRuleId(), action: 'allow' as const, type, value });
  for (const v of ['10.0.0.1', '2001:db8::1', '::1', '::ffff:192.168.1.1', '10.0.0.0/8', '2001:db8::/32']) assert.equal(ruleError(row('ip', v)), '', v);
  for (const v of ['10.0.0.0/8', '0.0.0.0/0', '2001:db8::/32', '::/0', '2001:db8::1/128']) assert.equal(ruleError(row('cidr', v)), '', v);
  assert.match(ruleError(row('ip', '10.0.0')), /valid IP address/);
  assert.match(ruleError(row('ip', 'example.com')), /valid IP address/);
  assert.match(ruleError(row('cidr', '10.0.0.1')), /valid CIDR block/);
  assert.match(ruleError(row('cidr', '2001:db8::/129')), /valid CIDR block/);
  assert.equal(ruleError(row('ip', '')), '');
  const stored = rulesFromAccess({ allowedCidrs: ['not-an-address'], blockedCidrs: [], allowedCountries: [], blockedCountries: [] });
  assert.equal(rulesHaveErrors(stored), false);
  assert.equal(rulesHaveErrors([updateRule(stored[0], { value: 'not-an-address!' })]), true);
  assert.equal(updateRule(stored[0], { type: 'cidr' }).value, '');
});

test('the protection confirms match the service: none, root bypass, other bypass paths', () => {
  const target = (path: string, accessAction?: 'bypass' | 'block', enabled = true): TargetDraft => ({
    kind: 'peer', targetType: 'peer', refId: 'p', refLabel: '', resolvedHost: '', protocol: 'http', port: '', path, enabled,
    skipTlsVerify: false, preservePath: false, accessAction,
  });
  const none = emptyProtection();
  assert.equal(protectionConfirm(none, [target('')])?.title, 'No Protection Configured');
  assert.match(protectionConfirm(none, [target('')])!.message, /^This service has no authentication/);
  const withPassword = { ...emptyProtection(), password: { enabled: true } };
  assert.equal(protectionConfirm(withPassword, [target('')]), null);
  const root = protectionConfirm(withPassword, [target('/', 'bypass')]);
  assert.equal(root?.title, 'No Protection Configured');
  assert.match(root!.message, /^A target on "\/" bypasses authentication/);
  const restricted = { ...withPassword, crowdsec: 'enforce' };
  assert.equal(protectionConfirm(restricted, [target('/', 'bypass')])?.title, 'Authentication Bypassed');
  const paths = protectionConfirm(withPassword, [target('/api', 'bypass'), target('health', 'bypass'), target('/off', 'bypass', false)]);
  assert.equal(paths?.message, "Requests to /api, /health skip this service's authentication. No access control rules are configured (CrowdSec Observe only logs), so these paths are open to everyone on the internet. Continue?");
  const observeOnly = { ...withPassword, crowdsec: 'observe' };
  assert.equal(protectionConfirm(observeOnly, [target('/', 'bypass')])?.title, 'No Protection Configured');
  assert.equal(protectionConfirm({ ...withPassword, isPrivate: true }, [target('/', 'bypass')]), null);
  assert.equal(exposeConfirm(none)?.title, 'No Protection Configured');
  assert.equal(exposeConfirm(withPassword), null);
});

test('a new service sends every target kind and the whole protection', () => {
  const drafts: TargetDraft[] = [
    { kind: 'peer', targetType: 'peer', refId: 'peer-1', refLabel: 'laptop', resolvedHost: 'laptop.netbird.cloud', protocol: 'http', port: '', path: '', enabled: true, skipTlsVerify: false, preservePath: false },
    { kind: 'resource', targetType: 'domain', refId: 'res-1', refLabel: 'app', resolvedHost: 'app.internal', protocol: 'https', port: '8443', path: '/app', enabled: true, skipTlsVerify: true, preservePath: true, accessAction: 'bypass' },
    { kind: 'cluster', targetType: 'cluster', refId: 'eu.proxy.example.com', refLabel: 'eu.proxy.example.com', resolvedHost: ' 127.0.0.1 ', protocol: 'http', port: '9000', path: '/c', enabled: true, skipTlsVerify: false, preservePath: false },
    { kind: 'container', targetType: 'container', refId: '', refLabel: 'Grafana.Internal', resolvedHost: 'Grafana.Internal', networkId: 'net-1', protocol: 'http', port: '3000', path: '/g', enabled: true, skipTlsVerify: true, preservePath: false },
  ];
  const pin = oneTimePin();
  const input = buildCreateInput({
    name: ' ', domain: 'app.example.com', cluster: 'eu.proxy.example.com', targets: drafts,
    protection: { ...emptyProtection(), pin: { enabled: true, value: pin } }, passHostHeader: true, rewriteRedirects: false,
  });
  assert.equal(input.name, undefined);
  assert.deepEqual(input.targets, [
    { type: 'peer', target_type: 'peer', id: 'peer-1', port: 80, protocol: 'http', enabled: true },
    { type: 'domain', target_type: 'domain', id: 'res-1', port: 8443, protocol: 'https', path: '/app', enabled: true, skipTlsVerify: true, preservePath: true, accessAction: 'bypass' },
    { type: 'cluster', target_type: 'cluster', id: 'eu.proxy.example.com', host: '127.0.0.1', port: 9000, protocol: 'http', path: '/c', enabled: true },
    { type: 'container', networkId: 'net-1', containerDomain: 'grafana.internal', port: 3000, protocol: 'http', path: '/g', enabled: true },
  ]);
  assert.deepEqual(input.auth, {
    sso: { enabled: false, groups: [] }, password: { enabled: false }, pin: { enabled: true, value: pin }, headers: [],
  });
  assert.deepEqual(input.access, { allowedCidrs: [], blockedCidrs: [], allowedCountries: [], blockedCountries: [], crowdsec: 'off' });
  assert.equal(input.private, false);
});

test('the target form refuses what NetBird would refuse, in the order the user sees it', () => {
  const pick = { kind: 'peer' as const, targetType: 'peer', refId: 'p', refLabel: 'p', resolvedHost: 'p' };
  const f = { pick, clusterHost: '', containerNetworkId: '', containerDomain: '', protocol: 'http', port: '', path: '', accessAction: undefined, taken: [] as string[], isPrivate: false };
  assert.equal(targetFormError(f), '');
  assert.match(targetFormError({ ...f, pick: null }), /^Choose where/);
  assert.match(targetFormError({ ...f, pick: { ...pick, kind: 'cluster' } }), /host the proxy should dial/);
  assert.match(targetFormError({ ...f, pick: { ...pick, kind: 'container' } }), /network of the Docker host/);
  assert.match(targetFormError({ ...f, pick: { ...pick, kind: 'container' }, containerNetworkId: 'n', containerDomain: 'grafana' }), /domain format/);
  assert.match(targetFormError({ ...f, port: '70000' }), /valid port/);
  assert.match(targetFormError({ ...f, taken: ['/'] }), /already used by another target/);
  assert.match(targetFormError({ ...f, accessAction: 'bypass', isPrivate: true }), /NetBird-Only/);
  const targets = editBaseline(service()).targets;
  assert.deepEqual(takenPaths(targets, 1), ['/', '/docs']);
});

test('domains: the default base is the Settings choice when offered, the cluster follows the domain', () => {
  const domains: ProxyDomain[] = [
    { id: 'd0', domain: 'pending.example.com', type: 'custom', validated: false, cluster: 'eu.proxy.example.com', requireSubdomain: false },
    { id: 'd1', domain: 'eu.proxy.example.com', type: 'free', validated: true, cluster: '', requireSubdomain: true },
    { id: 'd2', domain: 'apps.example.com', type: 'custom', validated: true, cluster: 'us.proxy.example.com', requireSubdomain: false },
  ];
  assert.equal(defaultBaseDomain(domains, 'apps.example.com'), 'apps.example.com');
  assert.equal(defaultBaseDomain(domains, 'gone.example.com'), 'eu.proxy.example.com');
  assert.equal(defaultBaseDomain(domains, 'pending.example.com'), 'eu.proxy.example.com');
  assert.equal(composeDomain({ sub: '', base: 'eu.proxy.example.com' }, domains), '');
  assert.equal(composeDomain({ sub: 'Wiki', base: 'eu.proxy.example.com' }, domains), 'wiki.eu.proxy.example.com');
  assert.equal(composeDomain({ sub: '', base: 'apps.example.com' }, domains), 'apps.example.com');
  const clusters = [{ id: 'c', address: 'eu.proxy.example.com', type: 'shared', online: true, connectedProxies: 1, private: false, services: 0 }];
  assert.equal(clusterForDomain(domains, clusters, 'apps.example.com'), 'us.proxy.example.com');
  assert.equal(clusterForDomain(domains, clusters, 'eu.proxy.example.com'), 'eu.proxy.example.com');
  assert.equal(clusterForDomain(domains, [], 'unknown.example.com'), '');
});

test('stored group ids the list does not know stay selected and show their id', () => {
  const groups = [{ id: 'g-eng', name: 'Engineering' }];
  const shown = groupsForIds(['g-eng', 'g-gone'], groups);
  assert.deepEqual(shown, [{ id: 'g-eng', name: 'Engineering' }, { id: 'g-gone', name: 'g-gone' }]);
  assert.deepEqual(groupIds(shown), ['g-eng', 'g-gone']);
  assert.deepEqual(groupIds([{ name: 'typed' }, { id: 'g-eng', name: 'Engineering' }]), ['g-eng']);
});

test('a stored target missing from the target options shows its stored host, not its id', () => {
  const draft = draftFromStored({ target_type: 'host', target_id: 'res-gone', host: '10.0.5.5', port: 22, protocol: 'tcp', path: '', enabled: true, direct: false }, '');
  assert.equal(targetDestination(draft, { peers: [], resources: [], groups: [], peersLoaded: true, resourcesLoaded: true, groupsLoaded: true }), 'tcp://10.0.5.5:22');
  assert.equal(targetDestination(draft, undefined), 'tcp://10.0.5.5:22');
});

test('Service Enabled is sent only when the switch ends up changed', () => {
  const base = editBaseline(service());
  assert.deepEqual(buildEditPatch(base, { ...formOf(base), enabled: false }).patch, { domain: 'wiki.example.com', enabled: false });
  assert.equal('enabled' in buildEditPatch(base, { ...formOf(base), enabled: true, name: 'renamed' }).patch, false);
});

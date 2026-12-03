import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer, type ViteDevServer } from 'vite';
import type { AdminEvent, UserRef } from '../src/lib/types.ts';
import {
  capitalise,
  initiatorEmail,
  initiatorName,
  type MetaType,
  resolveActivityCode,
  safeExternalUrl,
  SENTENCE_KEYS,
  sentenceMeta,
  toNetbirdActivity,
} from '../src/lib/netbirdActivity.ts';
import { ACTIVITY_CODES } from '../src/netbird-dashboard/codes/activityCodes.ts';
import { getColorFromCode } from '../src/netbird-dashboard/modules/activity/utils.ts';

const SENTINEL = 'sentinel message that must not show';
const INITIATOR = 'u-initiator';
const USERS: Record<string, UserRef> = { [INITIATOR]: { display_name: 'v-initiator_name', email: 'initiator@example.com' } };
const countryName = (code: string) => (code === 'DE' ? 'Germany' : undefined);

let server: ViteDevServer;
let Description: ComponentType<Record<string, unknown>>;
let TypeIcon: ComponentType<Record<string, unknown>>;
let HelpIcon: ComponentType<Record<string, unknown>>;

before(async () => {
  server = await createServer({
    configFile: false,
    logLevel: 'silent',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false },
    resolve: {
      alias: {
        '@nb': fileURLToPath(new URL('../src/netbird-dashboard', import.meta.url)),
        '@': fileURLToPath(new URL('../src', import.meta.url)),
      },
    },
  });
  Description = (await server.ssrLoadModule('/src/netbird-dashboard/modules/activity/ActivityDescription.tsx')).default;
  TypeIcon = (await server.ssrLoadModule('/src/netbird-dashboard/modules/activity/ActivityTypeIcon.tsx')).default;
  HelpIcon = (await server.ssrLoadModule('lucide-react')).HelpCircleIcon;
});

after(async () => {
  await server?.close();
});

function sample(key: string, type: MetaType): unknown {
  if (type === 'number') return 15;
  if (type === 'boolean') return true;
  if (key === 'location_country_code') return 'DE';
  return `v-${key}`;
}

function wrongType(type: MetaType): unknown {
  if (type === 'string') return 42;
  if (type === 'number') return '15';
  return 'false';
}

function fullMeta(code: string): Record<string, unknown> {
  const spec = SENTENCE_KEYS[code];
  const keys = { ...spec.optional, ...spec.anyOf?.[0], ...spec.required };
  delete (keys as Record<string, MetaType>).initiator_name;
  return Object.fromEntries(Object.entries(keys).map(([k, t]) => [k, sample(k, t)]));
}

function adminEvent(code: string | null, meta: Record<string, unknown>, extra: Partial<AdminEvent> = {}): AdminEvent {
  return {
    id: 1,
    timestamp: '2026-12-01T10:00:00Z',
    message: SENTINEL,
    initiator_id: INITIATOR,
    meta,
    raw_json: code ? { activity_code: code } : {},
    ...extra,
  };
}

function render(ev: AdminEvent, users: Record<string, UserRef> = USERS) {
  const activity = toNetbirdActivity(ev, users);
  const html = renderToStaticMarkup(createElement(Description, { event: activity.event, countryName }));
  return { activity, html, text: html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() };
}

const FALLBACK = capitalise(SENTINEL);
const codes = Object.keys(SENTENCE_KEYS);

describe('sentence for every mapped code', () => {
  test('the map has one entry per upstream branch', () => {
    assert.equal(codes.length, 112);
  });

  for (const code of codes) {
    test(`${code} renders its upstream sentence with full meta`, () => {
      const meta = fullMeta(code);
      const { activity, text } = render(adminEvent(code, meta));
      assert.equal(activity.sentence, true);
      assert.equal(activity.event.activity_code, code);
      assert.ok(!text.includes(FALLBACK), `${code} fell back to the message: ${text}`);
      const spec = SENTENCE_KEYS[code];
      for (const [key, type] of Object.entries({ ...spec.required, ...spec.anyOf?.[0] })) {
        if (key === 'initiator_name') assert.match(text, /v-initiator_name/);
        else if (type === 'string') assert.ok(text.includes(`v-${key}`), `${code} lost ${key}: ${text}`);
        else if (type === 'boolean') assert.match(text, /Enabled/);
      }
      if (spec.optional?.location_country_code) assert.match(text, /Germany, v-location_city_name/);
      if (spec.optional?.grace_minutes) assert.match(text, /15 minutes/);
    });
  }

  for (const code of codes.filter((c) => Object.keys(SENTENCE_KEYS[c].required ?? {}).length)) {
    const [key, type] = Object.entries(SENTENCE_KEYS[code].required!)[0];
    test(`${code} falls back without ${key}`, () => {
      const meta = fullMeta(code);
      delete meta[key];
      const users = key === 'initiator_name' ? {} : USERS;
      const { activity, text } = render(adminEvent(code, meta), users);
      assert.equal(activity.sentence, false);
      assert.equal(activity.event.activity_code, '');
      assert.equal(activity.visualCode, code);
      assert.equal(text, FALLBACK);
    });

    if (key !== 'initiator_name') {
      test(`${code} falls back when ${key} has the wrong type`, () => {
        const meta = { ...fullMeta(code), [key]: wrongType(type) };
        const { activity, text } = render(adminEvent(code, meta));
        assert.equal(activity.sentence, false);
        assert.equal(text, FALLBACK);
      });
    }
  }
});

describe('typed and alternative keys', () => {
  test('auth given as the text "false" falls back', () => {
    const meta = { peer_name: 'web-1', domain: 'app.example.com', auth: 'false' };
    const { activity, text } = render(adminEvent('service.peer.expose', meta));
    assert.equal(activity.sentence, false);
    assert.equal(text, FALLBACK);
  });

  test('auth false renders Disabled', () => {
    const { text } = render(adminEvent('service.peer.expose', { peer_name: 'web-1', domain: 'app.example.com', auth: false }));
    assert.equal(text, 'Peer web-1 exposed service app.example.com with auth Disabled');
  });

  test('a route renders with either domains or a network range, and falls back with neither', () => {
    assert.match(render(adminEvent('route.add', { name: 'r1', domains: 'example.com' })).text, /domain\(s\) example\.com/);
    assert.match(render(adminEvent('route.add', { name: 'r1', network_range: '10.0.0.0/24' })).text, /10\.0\.0\.0\/24 range was created/);
    assert.equal(render(adminEvent('route.add', { name: 'r1' })).text, FALLBACK);
  });

  test('an optional key of the wrong type is dropped, not rendered', () => {
    const { activity, text } = render(adminEvent('peer.login.expire', { name: 'laptop', reason: 42 }));
    assert.equal(activity.sentence, true);
    assert.equal(text, 'Login of the peer laptop expired');
  });

  test('an object value never reaches a value chip', () => {
    const { text } = render(adminEvent('group.add', { name: { nested: true } }));
    assert.equal(text, FALLBACK);
  });

  test('integration without a platform keeps the upstream plain sentence', () => {
    assert.equal(render(adminEvent('integration.create', {})).text, 'Integration created');
  });

  test('sentenceMeta returns only the keys the branch reads', () => {
    assert.deepEqual(sentenceMeta('policy.add', { name: 'p', extra: 'x', policy_name: 'y' }), { name: 'p' });
    assert.equal(sentenceMeta('user.peer.login', { name: 'p' }), null);
    assert.equal(sentenceMeta(null, {}), null);
    assert.equal(sentenceMeta('toString', {}), null);
  });
});

describe('activity code', () => {
  test('the message table maps lower-cased NetBird messages', () => {
    assert.equal(ACTIVITY_CODES['group deleted'], 'group.delete');
    assert.deepEqual(resolveActivityCode({ message: 'Group Deleted', meta: {} }), { code: 'group.delete', visual: 'group.delete' });
  });

  test('raw_json.activity_code wins over the message', () => {
    assert.equal(resolveActivityCode({ message: 'group deleted', raw_json: { activity_code: 'policy.add' } }).code, 'policy.add');
  });

  test('peer added with a setup key name is peer.setupkey.add', () => {
    const { activity, text } = render(adminEvent(null, { name: 'laptop', ip: '100.64.0.5', setup_key_name: 'office' }, { message: 'Peer added' }));
    assert.equal(activity.event.activity_code, 'peer.setupkey.add');
    assert.equal(text, 'Peer laptop was added with the NetBird IP 100.64.0.5 using the setup key office');
  });

  test('peer added with raw_json.activity_code uses that code', () => {
    const meta = { name: 'laptop', ip: '100.64.0.5', setup_key_name: 'office' };
    const { activity, text } = render(adminEvent('peer.user.add', meta, { message: 'Peer added' }));
    assert.equal(activity.event.activity_code, 'peer.user.add');
    assert.equal(text, 'Peer laptop was added with the NetBird IP 100.64.0.5');
  });

  test('peer added without evidence falls back but keeps the peer icon and colour', () => {
    const { activity, text } = render(adminEvent(null, { name: 'laptop', ip: '100.64.0.5' }, { message: 'peer added' }));
    assert.equal(activity.sentence, false);
    assert.equal(text, 'Peer added');
    assert.equal(activity.visualCode, 'peer.user.add');
    const both = ACTIVITY_CODES['peer added'] as readonly string[];
    assert.deepEqual([...new Set(both.map((c) => c.split('.')[0]))], ['peer']);
    assert.deepEqual([...new Set(both.map(getColorFromCode))], ['green']);
  });

  test('a peer location renders with the country name from the app', () => {
    const meta = { name: 'laptop', ip: '100.64.0.5', location_connection_ip: '1.2.3.4', location_country_code: 'DE', location_city_name: 'Berlin' };
    const { html, text } = render(adminEvent('user.peer.add', meta));
    assert.equal(text, 'Peer laptop from 1.2.3.4 Germany, Berlin was added with the NetBird IP 100.64.0.5');
    assert.match(html, /flags\/4x3\/de\.svg/);
  });

  test('an unknown message has no code, the fallback text and the help icon', () => {
    const { activity, text } = render(adminEvent(null, { plan: 'team' }, { message: 'billing plan changed' }));
    assert.deepEqual(resolveActivityCode({ message: 'billing plan changed' }), { code: null, visual: null });
    assert.equal(text, 'Billing plan changed');
    assert.equal(activity.visualCode, '');
    const icon = (code: string) => renderToStaticMarkup(createElement(TypeIcon, { code }));
    assert.equal(icon(activity.visualCode), renderToStaticMarkup(createElement(HelpIcon, { size: 18, className: 'shrink-0' })));
    assert.notEqual(icon('peer.user.add'), icon(''));
  });

  test('a known code with empty webhook meta falls back to the capitalised message', () => {
    const { activity, text } = render(adminEvent(null, {}, { message: 'group deleted' }));
    assert.equal(activity.visualCode, 'group.delete');
    assert.equal(text, 'Group deleted');
  });

  test('a code with no upstream branch keeps the message', () => {
    const { activity, text } = render(adminEvent(null, { name: 'laptop' }, { message: 'user logged in peer' }));
    assert.equal(activity.visualCode, 'user.peer.login');
    assert.equal(text, 'User logged in peer');
  });
});

describe('action colour by the final segment', () => {
  const cases: [string, string][] = [
    ['peer.bulk_delete', 'red'],
    ['group.bulk_delete', 'red'],
    ['user.unblock', 'blue-darker'],
    ['user.block', 'red'],
    ['user.invite.link.delete', 'red'],
    ['user.invite', 'green'],
    ['setupkey.overuse', 'netbird'],
    ['peer.login.expire', 'red'],
    ['posture.check.created', 'green'],
    ['reseller.msp.deleted', 'red'],
    ['retention.purge', 'red'],
    ['user.peer.login', 'blue-darker'],
    ['settings.app_config', 'blue-darker'],
    ['', 'blue-darker'],
  ];
  for (const [code, color] of cases) {
    test(`${code || 'empty'} is ${color}`, () => assert.equal(getColorFromCode(code), color));
  }
});

describe('initiator and links', () => {
  const users: Record<string, UserRef> = { 'a|1': { display_name: 'Ada', email: 'ada@example.com' }, 'b|2': { email: 'bob@example.com' } };

  const by = (initiator_id?: string, extra: Partial<AdminEvent> = {}): AdminEvent => ({ initiator_id, ...extra });

  test('initiator names follow the app rules', () => {
    assert.equal(initiatorName(by('a|1'), users), 'Ada');
    assert.equal(initiatorName(by('b|2'), users), 'bob@example.com');
    assert.equal(initiatorName(by('sys'), users), 'System');
    assert.equal(initiatorName(by('svc123'), users), 'Service Account');
    assert.equal(initiatorName(by('oidc|' + 'x'.repeat(40)), users), 'oidc|' + 'x'.repeat(25) + '…');
    assert.equal(initiatorName(by(undefined), users), '-');
    assert.equal(initiatorEmail(by('a|1'), users), 'ada@example.com');
    assert.equal(initiatorEmail(by('b|2'), users), '');
  });

  test('an initiator outside the mirror shows the name stored on each event', () => {
    const gone = { 'c|3': { display_name: '', email: '' } };
    const first = by('c|3', { initiator_name: 'Cy Before', initiator_email: 'cy@old.example' });
    const second = by('c|3', { initiator_name: 'Cy After', initiator_email: 'cy@new.example' });
    assert.equal(initiatorName(first, gone), 'Cy Before');
    assert.equal(initiatorEmail(first, gone), 'cy@old.example');
    assert.equal(initiatorName(second, gone), 'Cy After');
    assert.equal(toNetbirdActivity(second, gone).event.initiator_name, 'Cy After');
    assert.equal(initiatorName(by('a|1', { initiator_name: 'Stale' }), users), 'Ada');
    assert.equal(initiatorName(by('c|3'), gone), 'c|3');
  });

  test('only http and https references become links', () => {
    assert.equal(safeExternalUrl('https://app.netbird.io/activity?id=5'), 'https://app.netbird.io/activity?id=5');
    assert.equal(safeExternalUrl('http://example.com/x'), 'http://example.com/x');
    assert.equal(safeExternalUrl('javascript:alert(1)'), null);
    assert.equal(safeExternalUrl('ftp://example.com'), null);
    assert.equal(safeExternalUrl(''), null);
    assert.equal(safeExternalUrl(undefined), null);
  });
});

describe('App Changes icon by action prefix', () => {
  const cases: [string, string][] = [
    ['peer.bulk_delete', 'peer'],
    ['group.create', 'group'],
    ['user.invite.resend', 'user'],
    ['profile.update', 'profile'],
    ['router.create', 'router'],
    ['proxy.service.create', 'proxy'],
    ['blocklist.add', 'blocklist'],
    ['recert.close', 'recert'],
    ['automation.run', 'automation'],
    ['tenant.plan', 'tenant'],
    ['recurring.create', 'recurring'],
    ['remote_access.setup_key', 'remote_access'],
    ['cleanup.ignore', 'cleanup'],
    ['wizard.run', 'unknown'],
    ['toString', 'unknown'],
    ['', 'unknown'],
  ];
  for (const [action, key] of cases) {
    test(`${action || 'empty'} uses the ${key} icon`, async () => {
      const { appChangeIconKey, AppChangeIcon } = await server.ssrLoadModule('/src/components/audit/AppChangeIcon.tsx');
      assert.equal(appChangeIconKey(action), key);
      assert.match(renderToStaticMarkup(createElement(AppChangeIcon, { action })), new RegExp(`data-icon="${key}"`));
    });
  }
});

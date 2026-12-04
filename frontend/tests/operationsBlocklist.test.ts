import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  blocklistFormError, blocklistMatches, blocklistPayload, enforceChip, enforceSelection, groupMatchesByNetwork, hasActiveEnforcer,
  scopeLabel, togglePayload, type BlocklistForm,
} from '../src/lib/blocklistView.ts';
import { ruleDraft, ruleFormError, rulePatch, rulePayload, withField } from '../src/lib/eventFiltering.ts';
import type { BlockedResourceMatch, BlocklistEntry, FilterRule } from '../src/lib/types.ts';

const entry = (patch: Partial<BlocklistEntry> = {}): BlocklistEntry => ({
  id: 1, value: '10.0.0.0/8', note: 'lab', scope: 'all', networks: [], enforce: 'none', enabled: true, mode: 'block', ...patch,
});

const form = (patch: Partial<BlocklistForm> = {}): BlocklistForm => ({
  value: '10.0.0.0/8', note: '', scope: 'all', networks: [], enforce: 'none', mode: 'block', maxPrefix: 24, ...patch,
});

test('pausing or resuming a limit entry keeps its width limit', () => {
  const limit = entry({ mode: 'limit', maxPrefix: 26 });
  assert.deepEqual(togglePayload(limit), {
    value: '10.0.0.0/8', note: 'lab', scope: 'all', networks: [], enforce: 'none', enabled: false, mode: 'limit', maxPrefix: 26,
  });
  assert.equal(togglePayload({ ...limit, enabled: false }).enabled, true);
  assert.equal(togglePayload({ ...limit, enabled: false }).mode, 'limit');
  assert.equal(togglePayload(entry()).maxPrefix, undefined);
});

test('saving an edited paused entry keeps it paused', () => {
  assert.equal(blocklistPayload(form(), entry({ enabled: false })).enabled, false);
  assert.equal(blocklistPayload(form(), entry()).enabled, true);
  assert.equal(blocklistPayload(form(), null).enabled, true);
});

test('entry payload trims text, drops networks for all and the prefix outside limit mode', () => {
  assert.deepEqual(blocklistPayload(form({ value: ' bad.example.com ', note: ' why ', networks: ['n1'] }), null), {
    value: 'bad.example.com', note: 'why', scope: 'all', networks: [], enforce: 'none', enabled: true, mode: 'block', maxPrefix: undefined,
  });
  assert.deepEqual(blocklistPayload(form({ scope: 'only', networks: ['n1'], mode: 'limit', maxPrefix: 28 }), null).networks, ['n1']);
  assert.equal(blocklistPayload(form({ mode: 'limit', maxPrefix: 28 }), null).maxPrefix, 28);
});

test('entry form errors match the old page', () => {
  assert.equal(blocklistFormError(form({ value: '  ' })), 'Enter an IP, CIDR or domain.');
  assert.equal(blocklistFormError(form({ value: 'bad.example.com', mode: 'limit' })), 'Limit mode requires an IPv4 address or CIDR range (domains can only be blocked).');
  assert.equal(blocklistFormError(form({ scope: 'except' })), 'Select at least one network for this scope.');
  assert.equal(blocklistFormError(form({ scope: 'only', networks: ['n1'] })), '');
});

test('labels, search and enforcer detection', () => {
  assert.equal(scopeLabel(entry()), 'All Networks');
  assert.equal(scopeLabel(entry({ scope: 'only', networks: ['a'] })), 'Only 1 Network');
  assert.equal(scopeLabel(entry({ scope: 'only', networks: ['a', 'b'] })), 'Only 2 Networks');
  assert.equal(scopeLabel(entry({ scope: 'except', networks: ['a', 'b'] })), 'All Except 2');
  assert.equal(enforceChip(entry()), null);
  assert.equal(enforceChip(entry({ enforce: 'delete' })), 'Deletes Existing');
  assert.equal(blocklistMatches(entry(), 'LAB'), true);
  assert.equal(blocklistMatches(entry(), '10.0'), true);
  assert.equal(blocklistMatches(entry(), 'all'), false);
  assert.equal(hasActiveEnforcer([entry({ enforce: 'disable', enabled: false })]), false);
  assert.equal(hasActiveEnforcer([entry({ enforce: 'disable' })]), true);
});

test('enforce sends only the checked matches and counts what will change', () => {
  const match = (id: string, action: 'disable' | 'delete', enabled = true): BlockedResourceMatch => ({
    resourceId: id, resourceName: id, address: '10.0.0.1', enabled, networkId: id.startsWith('a') ? 'na' : 'nb',
    networkName: '', matchedValue: '10.0.0.0/8', action, entryId: 1,
  });
  const matches = [match('a1', 'delete'), match('a2', 'disable'), match('b1', 'disable', false)];
  assert.deepEqual(enforceSelection(matches, new Set(['a1', 'b1'])), { ids: ['a1', 'b1'], deleteCount: 1, disableCount: 0 });
  assert.deepEqual(enforceSelection(matches, new Set()), { ids: [], deleteCount: 0, disableCount: 0 });
  assert.deepEqual(groupMatchesByNetwork(matches).map(([id, rows]) => [id, rows.length]), [['na', 2], ['nb', 1]]);
});

test('filter rule editing keeps existing rules as they are', () => {
  const rule: FilterRule = { id: 3, field: 'protocol', operator: 'regex', value: '^ic', enabled: false };
  const draft = ruleDraft(rule, ['any_addr']);
  assert.deepEqual(draft, { field: 'protocol', operator: 'regex', value: '^ic' });
  assert.deepEqual(rulePayload(draft, rule), { field: 'protocol', operator: 'regex', value: '^ic', enabled: false });
  assert.deepEqual(ruleDraft(null, ['source_addr']), { field: 'source_addr', operator: 'contains', value: '' });
  assert.deepEqual(rulePatch(rule, true), { field: 'protocol', operator: 'regex', value: '^ic', enabled: true });
});

test('switching the field to protocol or direction forces a valid equals value', () => {
  assert.deepEqual(withField({ field: 'any_addr', operator: 'contains', value: '10.' }, 'protocol'), { field: 'protocol', operator: 'equals', value: 'tcp' });
  assert.deepEqual(withField({ field: 'any_addr', operator: 'contains', value: 'udp' }, 'protocol'), { field: 'protocol', operator: 'equals', value: 'udp' });
  assert.deepEqual(withField({ field: 'protocol', operator: 'equals', value: 'tcp' }, 'direction'), { field: 'direction', operator: 'equals', value: 'egress' });
  assert.deepEqual(withField({ field: 'protocol', operator: 'equals', value: 'tcp' }, 'port'), { field: 'port', operator: 'equals', value: 'tcp' });
  assert.equal(ruleFormError({ field: 'any_addr', operator: 'contains', value: ' ' }), 'Value is required.');
  assert.equal(ruleFormError({ field: 'any_addr', operator: 'regex', value: '' }), '');
});

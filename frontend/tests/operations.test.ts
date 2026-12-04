import { test } from 'node:test';
import assert from 'node:assert/strict';
import { legacyOperationsPath, OPS_PATHS, opsPageAvailable } from '../src/lib/operationsPages.ts';
import { fmtBytes, fmtCount, fmtUptime, ingestionValue, jobMatches, jobRows, jobState } from '../src/lib/systemHealth.ts';
import type { IngestionHealth } from '../src/lib/types.ts';

test('old Operations tabs open the matching page', () => {
  assert.equal(legacyOperationsPath('', false), OPS_PATHS.health);
  assert.equal(legacyOperationsPath('?tab=cleanup', false), OPS_PATHS.cleanup);
  assert.equal(legacyOperationsPath('?tab=profiles', false), '/operations/access-profiles');
  assert.equal(legacyOperationsPath('?tab=access', false), '/operations/network-access');
  assert.equal(legacyOperationsPath('?tab=filtering&q=dns', false), '/operations/event-filtering?q=dns');
  assert.equal(legacyOperationsPath('?tab=posture', false), '/posture-checks');
  assert.equal(legacyOperationsPath('?tab=nope', false), OPS_PATHS.health);
});

test('Remote Access Health is not offered while managing a tenant', () => {
  assert.equal(opsPageAvailable('remote', true), false);
  assert.equal(opsPageAvailable('remote', false), true);
  assert.equal(opsPageAvailable('blocklist', true), true);
  assert.equal(legacyOperationsPath('?tab=remote', true), OPS_PATHS.health);
  assert.equal(legacyOperationsPath('?tab=remote', false), OPS_PATHS.remote);
});

test('job rows carry their label, description and state', () => {
  const base = { failures: 0, lastRunAt: null, lastOkAt: null, lastMs: 3 };
  const rows = jobRows({
    grantExpiry: { ...base, runs: 4, lastError: '' },
    custom: { ...base, runs: 0, lastError: '' },
    auditPull: { ...base, runs: 2, lastError: 'boom' },
  });
  assert.deepEqual(rows.map((r) => [r.key, r.label, r.state]), [
    ['grantExpiry', 'Temporary Access Expiry', 'ok'],
    ['custom', 'custom', 'waiting'],
    ['auditPull', 'Audit Events API Pull', 'error'],
  ]);
  assert.equal(jobState({ runs: 0, lastError: 'x' }), 'error');
  assert.equal(jobMatches(rows[2], 'BOOM'), true);
  assert.equal(jobMatches(rows[0], 'revokes temporary'), true);
  assert.equal(jobMatches(rows[1], 'expiry'), false);
});

test('sizes, counts and uptime read the way the old page showed them', () => {
  assert.equal(fmtBytes(0), '0 B');
  assert.equal(fmtBytes(512), '512 B');
  assert.equal(fmtBytes(1536), '1.5 KB');
  assert.equal(fmtCount(999), '999');
  assert.equal(fmtCount(1500), '1.5K');
  assert.equal(fmtCount(2_500_000), '2.5M');
  assert.equal(fmtUptime(59), '0m');
  assert.equal(fmtUptime(3 * 3600 + 120), '3h 2m');
  assert.equal(fmtUptime(2 * 86400 + 5 * 3600), '2d 5h');
});

function ingestion(over: Partial<IngestionHealth['webhook']>, extra: Partial<IngestionHealth> = {}): IngestionHealth {
  const pull = { enabled: false, lastRunAt: null, lastCount: 0, unsupported: false, lastError: null };
  return {
    webhook: { silent: false, quietHours: 0, lastDeliveryAt: null, status: { configured: true, enabled: true }, ...over } as IngestionHealth['webhook'],
    lastEventAt: null,
    trafficPull: pull,
    auditPull: pull,
    problems: [],
    ...extra,
  };
}

test('event ingestion summary', () => {
  assert.deepEqual(ingestionValue(ingestion({ silent: true, quietHours: 6 })), { value: 'No Deliveries 6h', warn: true });
  assert.deepEqual(ingestionValue(ingestion({ lastDeliveryAt: '2026-12-04T10:00:00Z', quietHours: 0 })), { value: 'Receiving', warn: false });
  assert.deepEqual(ingestionValue(ingestion({ lastDeliveryAt: '2026-12-04T10:00:00Z', quietHours: 3 })), { value: 'Quiet 3h', warn: false });
  assert.deepEqual(ingestionValue(ingestion({ status: { configured: false, enabled: false } } as never)), { value: 'Not Configured', warn: false });
  assert.equal(ingestionValue(ingestion({}, { problems: [{ kind: 'traffic_pull' } as never] })).value, 'Pull Failing');
});

test('inherited object keys are not treated as Operations tabs', () => {
  assert.equal(legacyOperationsPath('?tab=constructor', false), OPS_PATHS.health);
  assert.equal(legacyOperationsPath('?tab=toString', false), OPS_PATHS.health);
});

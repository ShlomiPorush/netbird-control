import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider, QueryObserver } from '@tanstack/react-query';
import { createServer, type ViteDevServer } from 'vite';
import type { MspBillingPlan, MspDigestConfig, MspTenant } from '../src/lib/types.ts';

type Mutations = {
  useChangeTenantPlan: (tenantId: string) => { mutateAsync: (plan: MspBillingPlan) => Promise<unknown> };
  useSaveMspDigest: () => { mutateAsync: (cfg: MspDigestConfig) => Promise<unknown> };
  tenantPlanMutationKey: (tenantId: string) => string[];
};

let server: ViteDevServer;
let mutations: Mutations;
let PlanCards: ComponentType<Record<string, unknown>>;
const realFetch = globalThis.fetch;

const TEAM: MspBillingPlan = { name: 'Team', tier: 'team', priceMonthly: 5, priceId: 'price-team', description: 'For teams', features: [] };
const BUSINESS: MspBillingPlan = { name: 'Business', tier: 'business', priceMonthly: 12, priceId: 'price-business', description: 'For businesses', features: [] };

const tenantRow = (over: Partial<MspTenant> = {}): MspTenant => ({
  id: 't-1',
  name: 'Acme',
  domain: 'acme.example',
  status: 'active',
  activatedAt: '2026-11-01T00:00:00Z',
  createdAt: '2026-11-01T00:00:00Z',
  groups: [],
  usage: null,
  plan: { tier: 'trial', remainingTrialDays: 10 },
  hasApiToken: true,
  ...over,
});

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
  mutations = (await server.ssrLoadModule('/src/lib/mutations.ts')) as unknown as Mutations;
  PlanCards = (await server.ssrLoadModule('/src/netbird-dashboard/cloud/msp/MSPTenantPlanTab.tsx')).TenantPlanCards;
});

after(async () => {
  globalThis.fetch = realFetch;
  await server?.close();
});

async function waitFor(check: () => boolean, what: string) {
  for (let i = 0; i < 200; i++) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.fail(`timed out waiting until ${what}`);
}

const answerWith = (status: number, body: unknown) => {
  globalThis.fetch = async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
};

function newClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
}

function hook<T>(qc: QueryClient, use: () => T): T {
  let value: T | undefined;
  const Capture = () => {
    value = use();
    return null;
  };
  renderToStaticMarkup(createElement(QueryClientProvider, { client: qc }, createElement(Capture)));
  return value!;
}

function deferredReads<T>(qc: QueryClient, queryKey: string[], first: T) {
  let reads = 0;
  let finish: (value: T) => void = () => undefined;
  let fail: (error: Error) => void = () => undefined;
  const observer = new QueryObserver(qc, {
    queryKey,
    queryFn: () => {
      reads++;
      if (reads === 1) return Promise.resolve(first);
      return new Promise<T>((resolve, reject) => {
        finish = resolve;
        fail = reject;
      });
    },
  });
  const unsubscribe = observer.subscribe(() => undefined);
  return { reads: () => reads, finish: (v: T) => finish(v), fail: (e: Error) => fail(e), refetch: () => observer.refetch(), unsubscribe };
}

for (const [label, status, body] of [
  ['a failed', 504, { error: 'Gateway timeout' }],
  ['a successful', 200, { ok: true }],
] as const) {
  test(`${label} plan change reloads the tenant list and counts as running until the reload ends`, async () => {
    const qc = newClient();
    const change = hook(qc, () => mutations.useChangeTenantPlan('t-1'));
    const tenants = deferredReads(qc, ['msp-tenants'], [tenantRow()]);
    await waitFor(() => tenants.reads() === 1, 'the tenant list loaded');
    answerWith(status, body);
    const outcome = change.mutateAsync(TEAM).then(() => 'resolved', (e: Error) => e.message);
    await waitFor(() => tenants.reads() === 2, 'the tenant list reloads');
    const running = () => qc.isMutating({ mutationKey: mutations.tenantPlanMutationKey('t-1') });
    assert.equal(running(), 1, 'the plan change still runs while the tenant list reloads');
    tenants.finish([tenantRow()]);
    assert.equal(await outcome, status === 200 ? 'resolved' : 'Gateway timeout');
    assert.equal(running(), 0, 'the plan change ends once the tenant list is back');
    tenants.unsubscribe();
  });
}

test('a successful plan change shows the new tier even when the reload of the tenant list fails', async () => {
  const qc = newClient();
  const change = hook(qc, () => mutations.useChangeTenantPlan('t-1'));
  const tenants = deferredReads(qc, ['msp-tenants'], [tenantRow(), tenantRow({ id: 't-2' })]);
  await waitFor(() => tenants.reads() === 1, 'the tenant list loaded');
  answerWith(200, { ok: true });
  const outcome = change.mutateAsync(TEAM);
  await waitFor(() => tenants.reads() === 2, 'the tenant list reloads');
  tenants.fail(new Error('NetBird is down'));
  await outcome;
  const rows = qc.getQueryData<MspTenant[]>(['msp-tenants']) || [];
  assert.deepEqual(rows.map((t) => [t.id, t.plan]), [
    ['t-1', { tier: 'team', remainingTrialDays: null }],
    ['t-2', { tier: 'trial', remainingTrialDays: 10 }],
  ]);
  tenants.unsubscribe();
});

test('the plan buttons stay disabled with a notice while the current plan is unknown', () => {
  const qc = newClient();
  qc.setQueryData(['msp-billing-plans'], { currency: 'usd', plans: [TEAM, BUSINESS] });
  const render = (tenant: MspTenant, disabled = false) =>
    renderToStaticMarkup(createElement(QueryClientProvider, { client: qc }, createElement(PlanCards, { tenant, disabled })));
  const unknown = render(tenantRow({ plan: null }));
  assert.match(unknown, /The current plan could not be read\. Refresh and try again\./);
  assert.equal((unknown.match(/<button[^>]*disabled=""/g) || []).length, 2);
  const known = render(tenantRow());
  assert.doesNotMatch(known, /could not be read/);
  assert.equal((known.match(/<button[^>]*disabled=""/g) || []).length, 0);
  assert.doesNotMatch(render(tenantRow({ plan: null }), true), /could not be read/);
});

test('an older digest read that ends after a save does not replace the saved config', async () => {
  const before: MspDigestConfig = { enabled: false, day: 1, hour: 8, telegram: true, emails: ['old@example.com'] };
  const saved: MspDigestConfig = { enabled: true, day: 1, hour: 8, telegram: true, emails: ['new@example.com'] };
  const qc = newClient();
  const save = hook(qc, () => mutations.useSaveMspDigest());
  const digest = deferredReads(qc, ['msp-digest'], before);
  await waitFor(() => qc.getQueryData(['msp-digest']) !== undefined, 'the digest loaded');
  void digest.refetch();
  await waitFor(() => digest.reads() === 2, 'the digest reloads');
  answerWith(200, saved);
  await save.mutateAsync(saved);
  digest.finish(before);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual(qc.getQueryData(['msp-digest']), saved);
  digest.unsubscribe();
});

import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider, QueryObserver } from '@tanstack/react-query';
import { createServer, type ViteDevServer } from 'vite';

type PlanMutation = (priceId: string) => Promise<unknown>;
type Mutations = {
  useChangeTenantPlan: (tenantId: string) => { mutateAsync: PlanMutation };
  tenantPlanMutationKey: (tenantId: string) => string[];
};

let server: ViteDevServer;
let mutations: Mutations;
const realFetch = globalThis.fetch;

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

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  let mutateAsync: PlanMutation | undefined;
  const Capture = () => {
    mutateAsync = mutations.useChangeTenantPlan('t-1').mutateAsync;
    return null;
  };
  renderToStaticMarkup(createElement(QueryClientProvider, { client: qc }, createElement(Capture)));

  let tenantReads = 0;
  let finishReload: () => void = () => undefined;
  const tenants = new QueryObserver(qc, {
    queryKey: ['msp-tenants'],
    queryFn: () => {
      tenantReads++;
      if (tenantReads === 1) return Promise.resolve([]);
      return new Promise<never[]>((resolve) => {
        finishReload = () => resolve([]);
      });
    },
  });
  const unsubscribe = tenants.subscribe(() => undefined);
  const running = () => qc.isMutating({ mutationKey: mutations.tenantPlanMutationKey('t-1') });
  return {
    change: (priceId: string) => mutateAsync!(priceId),
    tenantReads: () => tenantReads,
    finishReload: () => finishReload(),
    running,
    unsubscribe,
  };
}

for (const [label, status, body] of [
  ['a failed', 504, { error: 'Gateway timeout' }],
  ['a successful', 200, { ok: true }],
] as const) {
  test(`${label} plan change reloads the tenant list and counts as running until the reload ends`, async () => {
    const s = setup();
    await waitFor(() => s.tenantReads() === 1, 'the tenant list loaded');
    globalThis.fetch = async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
    const outcome = s.change('price-team').then(() => 'resolved', (e: Error) => e.message);
    await waitFor(() => s.tenantReads() === 2, 'the tenant list reloads');
    assert.equal(s.running(), 1, 'the plan change still runs while the tenant list reloads');
    s.finishReload();
    assert.equal(await outcome, status === 200 ? 'resolved' : 'Gateway timeout');
    assert.equal(s.running(), 0, 'the plan change ends once the tenant list is back');
    s.unsubscribe();
  });
}

import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer, type ViteDevServer } from 'vite';
import type { MspBillingPlan, MspTenant } from '../src/lib/types.ts';

type Component = ComponentType<Record<string, unknown>>;

let server: ViteDevServer;
let PlanCell: Component;
let UsersCell: Component;
let CostCell: Component;
let PlanCard: Component;
let StatusBadge: Component;
let Readiness: Component;

const TEAM: MspBillingPlan = { name: 'Team', tier: 'team', priceMonthly: 5, priceId: 'price-team', description: 'For teams', features: ['Feature A'] };
const BUSINESS: MspBillingPlan = { name: 'Business', tier: 'business', priceMonthly: 12, priceId: 'price-business', description: 'For businesses', features: [] };

const tenant = (over: Partial<MspTenant> = {}): MspTenant => ({
  id: 't-1',
  name: 'Acme',
  domain: 'acme.example',
  status: 'active',
  activatedAt: '2026-11-01T00:00:00Z',
  createdAt: '2026-11-01T00:00:00Z',
  groups: [],
  usage: { activeUsers: 3, totalUsers: 4, activePeers: 140, totalPeers: 150 },
  plan: { tier: 'team', remainingTrialDays: null },
  ...over,
});

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const render = (c: Component, props: Record<string, unknown>) => renderToStaticMarkup(createElement(c, props));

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
  PlanCell = (await server.ssrLoadModule('/src/netbird-dashboard/cloud/msp/table/TenantPlanCell.tsx')).TenantPlanCell;
  UsersCell = (await server.ssrLoadModule('/src/netbird-dashboard/cloud/msp/table/TenantUsersCell.tsx')).TenantUsersCell;
  CostCell = (await server.ssrLoadModule('/src/netbird-dashboard/cloud/msp/table/TenantPlanCostCell.tsx')).TenantPlanCostCell;
  PlanCard = (await server.ssrLoadModule('/src/netbird-dashboard/modules/billing/PlanCard.tsx')).PlanCard;
  StatusBadge = (await server.ssrLoadModule('/src/components/tenants/TenantStatusBadge.tsx')).TenantStatusBadge;
  Readiness = (await server.ssrLoadModule('/src/components/tenants/ReadinessChip.tsx')).ReadinessList;
});

after(async () => {
  await server?.close();
});

test('the status badge shows the label of each status', () => {
  assert.equal(text(render(StatusBadge, { status: 'pending' })), 'Pending Verification');
  assert.equal(text(render(StatusBadge, { status: 'invited' })), 'Invited');
});

test('Upgrade Plan shows on an expired trial only when an action is passed', () => {
  const expired = { status: 'active', plan: { tier: 'trial', remainingTrialDays: 0 } };
  assert.match(text(render(PlanCell, { ...expired, onUpgrade: () => undefined })), /Trial Expired Upgrade Plan/);
  assert.doesNotMatch(text(render(PlanCell, expired)), /Upgrade Plan/);
});

test('the users cell shows the active users, and "-" without usage', () => {
  assert.equal(text(render(UsersCell, { tenant: tenant() })), '3');
  assert.equal(text(render(UsersCell, { tenant: tenant({ usage: null }) })), '-');
});

test('the cost cell shows the estimate in the MSP currency', () => {
  assert.equal(text(render(CostCell, { tenant: tenant(), plans: [TEAM, BUSINESS], currency: 'usd' })), '$ 20.00');
});

test('the plan card offers Upgrade To, Downgrade To and Current Plan by the current plan', () => {
  const base = { currency: 'usd', isSubscribing: false, disabled: false, onClick: () => undefined };
  const current = render(PlanCard, { ...base, plan: TEAM, currentPlan: TEAM });
  assert.match(text(current), /Current Plan/);
  assert.match(current, /disabled=""/);
  assert.match(text(render(PlanCard, { ...base, plan: BUSINESS, currentPlan: TEAM })), /Upgrade To Business/);
  assert.match(text(render(PlanCard, { ...base, plan: TEAM, currentPlan: BUSINESS })), /Downgrade To Team/);
  assert.match(text(render(PlanCard, { ...base, plan: BUSINESS, buttonText: { upgrade: 'Continue With', downgrade: 'Downgrade To' } })), /Continue With Business/);
});

test('the readiness list marks every check', () => {
  const html = render(Readiness, { readiness: { verified: true, serviceUser: false, webhookEvents: true, webhookNotif: false, telegram: false } });
  assert.equal(text(html), 'Domain Verified Service User Events Webhook Notifications Webhook Telegram');
});

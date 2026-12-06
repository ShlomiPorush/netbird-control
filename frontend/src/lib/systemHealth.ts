import type { IngestionHealth, SchedulerHealth } from '@/lib/types';

export const SCHED_LABELS: Record<string, string> = {
  automations: 'Automations',
  grantExpiry: 'Temporary Access Expiry',
  grantReconcile: 'Grant Device Reconcile',
  grantCrashCleanup: 'Crashed-Grant Cleanup',
  bypassExpiry: 'Bypass Expiry & Temp-Device Delete',
  requestEscalation: 'Request Reminders & Auto-Expire',
  accessReviewDigest: 'Weekly Access Review Digest',
  trafficAnomalies: 'Traffic Anomaly Scan',
  recurringAccess: 'Recurring Access',
  recertification: 'Access Recertification',
  ipHistorySync: 'IP History Sync',
  proxyLogsSync: 'Proxy Access Logs Sync',
  trafficPull: 'Traffic Events API Pull',
  auditPull: 'Audit Events API Pull',
  retentionPurge: 'Event Retention Purge',
  netbirdCloudStatus: 'NetBird Cloud Status',
  mspDigest: 'Weekly MSP Digest',
  internalBackup: 'Internal Encrypted Backup',
  tenantTokenRotation: 'Tenant Token Rotation',
  resetStuckAutomations: 'Startup: Reset Stuck Automations',
  resetStuckGrants: 'Startup: Reset Stuck Grants',
  remoteAccessRecheck: 'Remote Access Session Re-Check',
  remoteAccessSync: 'Remote Access Gateway Sync',
  remoteBrowser: 'Remote Browser Sessions',
};

export const SCHED_DESCRIPTIONS: Record<string, string> = {
  automations: 'Runs due automation jobs every 60s - imports resources from their configured sources into networks, honoring the blocklist and duplicate-address guards.',
  grantExpiry: 'Every 60s: revokes temporary access grants whose time is up and removes their groups/policies, so an expired grant can never leave access behind.',
  grantReconcile: "Every 60s: keeps active grants aligned with each user's CURRENT devices - newly enrolled devices join the grant, removed devices drop off.",
  grantCrashCleanup: 'Every 60s: removes grants left half-created by a crash or restart, so nothing stays partially configured in NetBird.',
  bypassExpiry: 'Every 60s: ends timed device bypasses - the device is blocked again until compliant, and a TEMPORARY device is deleted from NetBird entirely.',
  requestEscalation: 'Every 60s: sends the one-time Telegram reminder for pending access requests and auto-expires stale ones (timings in Settings → Security).',
  accessReviewDigest: 'Sends the weekly digest of everything currently open - active grants, bypasses, permissions, auto-approval rules, pending requests - to Telegram/email on its configured day and hour.',
  trafficAnomalies: 'Every 60s: watches for traffic spikes (a device moving far above its own 7-day hourly average) and country changes, alerting Telegram (thresholds in Settings → Security).',
  recurringAccess: "Every 60s: opens and closes recurring-access windows - creates the grant when a rule's schedule starts and revokes it when the window ends.",
  recertification: 'Opens a new access-review round when the configured interval has passed and nudges Telegram when a round is overdue (checked every 60s).',
  ipHistorySync: 'Every 60s: refreshes the peers cache and records which device/user held each NetBird IP as time intervals - this powers the IP History page.',
  proxyLogsSync: "Every 5 minutes: copies new reverse-proxy access logs from NetBird Cloud (which keeps only 7 days) into the app's database, where Data Retention governs them.",
  trafficPull: 'Every 5 minutes: for accounts that opted in (Settings → Webhook), reads traffic events from the NetBird API and stores them like streamed webhook events. A no-op for accounts that leave it off.',
  auditPull: 'Every 5 minutes: for accounts that opted in (Settings → Webhook), reads audit events from the NetBird API and stores them like webhook events. A no-op for accounts that leave it off.',
  netbirdCloudStatus: 'Every 5 minutes: reads status.netbird.io and alerts admins when a NetBird Cloud incident opens or closes (Settings → Security). Only for accounts on NetBird Cloud.',
  mspDigest: "Hourly check: on the configured day and hour, sends the weekly snapshot of every MSP tenant to main's Telegram and/or email. Off by default.",
  remoteAccessRecheck: "Every 60s while browser sessions are open: reads NetBird again and closes any session whose user lost access, was blocked or lost the permission. Sessions also close when access can't be verified for 2.5 minutes.",
  remoteAccessSync: 'Every 10 minutes while Remote Access is on: keeps the Browser Gateway policy in place and adds new resources of the selected networks to the gateway target group.',
  remoteBrowser: 'Every 60s while browser sessions are on: keeps open and disconnected browsers alive, closes those past their keep-alive or whose user lost access, and records their connections.',
  internalBackup: 'Hourly check: at the configured hour, writes the daily envelope-encrypted full backup to the backup folder. Off until a passphrase and a folder are set.',
  retentionPurge: 'Checked every 10 minutes, acts once per day: deletes traffic + NetBird events older than the Data Retention setting. Disabled retention = nothing is ever deleted.',
  tenantTokenRotation: "Hourly: re-issues each MSP tenant's managed service-user token when it is within 30 days of its 365-day expiry, so tenant access never lapses.",
  resetStuckAutomations: "One-time at startup: clears automations left flagged as 'running' by a crash, so the scheduler can pick them up again.",
  resetStuckGrants: 'One-time at startup: clears temporary grants left flagged mid-operation by a crash, so expiry/reconcile can handle them normally.',
};

export type JobState = 'error' | 'ok' | 'waiting';

export const JOB_STATE_LABELS: Record<JobState, string> = { error: 'Error', ok: 'OK', waiting: 'Waiting' };

export function jobState(s: Pick<SchedulerHealth, 'lastError' | 'runs'>): JobState {
  return s.lastError ? 'error' : s.runs ? 'ok' : 'waiting';
}

export interface JobRow extends SchedulerHealth { key: string; label: string; description: string; state: JobState }

export function jobRows(schedulers: Record<string, SchedulerHealth>): JobRow[] {
  return Object.entries(schedulers).map(([key, s]) => ({
    ...s,
    key,
    label: SCHED_LABELS[key] || key,
    description: SCHED_DESCRIPTIONS[key] || '',
    state: jobState(s),
  }));
}

export function jobMatches(row: JobRow, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [row.label, row.description, row.lastError || ''].some((v) => v.toLowerCase().includes(q));
}

export function fmtBytes(b: number): string {
  if (!b) return '0 B';
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(u.length - 1, Math.floor(Math.log(b) / Math.log(1024)));
  return `${(b / 1024 ** i).toFixed(i ? 1 : 0)} ${u[i]}`;
}

export function fmtUptime(sec: number): string {
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
}

export function fmtCount(n: number): string {
  return n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(n);
}

export function ingestionValue(data: IngestionHealth): { value: string; warn: boolean } {
  const w = data.webhook;
  const pullFailing = data.problems.some((p) => p.kind !== 'webhook_silent');
  const pulling = data.trafficPull.enabled || data.auditPull.enabled;
  const webhookOff = !!w.status && (!w.status.configured || !w.status.enabled);
  const value = w.silent ? `No Deliveries ${w.quietHours}h`
    : pullFailing ? 'Pull Failing'
      : webhookOff ? (pulling ? 'API Pull' : 'Not Configured')
        : w.lastDeliveryAt ? (w.quietHours < 1 ? 'Receiving' : `Quiet ${w.quietHours}h`)
          : w.status ? 'Waiting'
            : 'Unknown';
  return { value, warn: w.silent || pullFailing };
}

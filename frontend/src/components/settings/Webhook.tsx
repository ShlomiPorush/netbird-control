import { useMemo, useState, type ReactNode } from 'react';
import { Copy, Check, Zap } from 'lucide-react';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import { Input } from '@nb/components/Input';
import { FormField } from '@/components/access/AccessFormParts';
import { useWebhookConfig, useNetbirdWebhookStatus, useTrafficPull, useAuditPull } from '@/lib/queries';
import { useSaveWebhook, useSaveWebhookSilence, useAutoConfigureNbNotifications, useAutoConfigureNbEvents, useSetTrafficPull, useSetAuditPull } from '@/lib/mutations';
import type { AutoConfigureNbResult, NetbirdFeatureStatus, TrafficPullStatus, WebhookDelivery } from '@/lib/types';
import { useConfirm } from '@/contexts/ConfirmContext';
import { formatTimestamp } from '@/lib/logfmt';
import { cn } from '@/lib/cn';
import { eventsConfirmText, isTenantEndpoint, notifEndpoint as toNotifEndpoint, silenceDraft } from '@/lib/settingsView';
import { CheckRow, Feedback, Intro, PanelTitle, SecretInput, SettingsLoading, SettingsPanel, StatusDot } from './SettingsParts';

function Pill({ tone, dot, children, title }: {
  tone: 'green' | 'amber' | 'gray'; dot: 'pulse' | 'solid' | 'muted'; children: ReactNode; title?: string;
}) {
  const tones = {
    green: 'bg-green-500/10 text-green-400',
    amber: 'bg-amber-500/10 text-amber-400',
    gray: 'bg-nb-gray-900 text-nb-gray-400',
  }[tone];
  const dotCls = { pulse: 'bg-green-500 animate-pulse', solid: 'bg-amber-500', muted: 'bg-nb-gray-600' }[dot];
  return (
    <span title={title}
      className={cn('inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[0.72rem] font-medium', tones)}>
      <span className={cn('h-1.5 w-1.5 rounded-full', dotCls)} /> {children}
    </span>
  );
}

function IngestStatus({ status, loading, lastAt, delivery }: { status: NetbirdFeatureStatus | undefined; loading: boolean; lastAt: string | null; delivery?: WebhookDelivery }) {
  const lastNote = lastAt ? ` Last data received ${formatTimestamp(lastAt)}.` : '';
  if (loading || status === undefined) return <Pill tone="gray" dot="muted">Checking...</Pill>;
  if (delivery?.silent) {
    return <Pill tone="amber" dot="solid" title={`No delivery reached this app for ${delivery.quietHours} hours.`}>No Deliveries</Pill>;
  }
  if (status === null) return <Pill tone="gray" dot="muted" title="Could not read the integration status from NetBird.">Unknown</Pill>;
  if (status.configured && status.enabled) {
    return <Pill tone="green" dot="pulse" title={`Configured and enabled in NetBird.${lastNote}`}>Active</Pill>;
  }
  if (status.configured && !status.enabled) {
    return <Pill tone="amber" dot="solid" title={`The integration exists in NetBird but is disabled.${lastNote}`}>Disabled In NetBird</Pill>;
  }
  return <Pill tone="gray" dot="muted" title="No matching integration is set up in NetBird.">Not Configured</Pill>;
}

function DeliveryHealth({ delivery, silenceHours }: { delivery?: WebhookDelivery; silenceHours: number | null }) {
  const save = useSaveWebhookSilence();
  const [draft, setDraft] = useState<string | null>(null);
  const { value, valid, dirty, parsed } = silenceDraft(draft, silenceHours);

  const onSave = () => {
    if (!dirty || save.isPending) return;
    save.mutate(parsed, { onSuccess: () => setDraft(null) });
  };

  return (
    <div className="flex flex-col gap-3">
      {delivery?.silent && (
        <Callout variant="warning">
          <div className="font-medium">No Deliveries For {delivery.quietHours} Hours</div>
          <div className="mt-0.5">
            NetBird has not delivered any event to this app since {formatTimestamp(delivery.lastDeliveryAt || delivery.trackingSince || '')}.
            Check the Event Streaming integration in NetBird, and anything in front of the app that could block or redirect /api/webhook.
          </div>
        </Callout>
      )}
      <p className="text-[0.8rem] text-nb-gray-400">
        {!delivery
          ? 'Delivery status is unavailable.'
          : delivery.lastDeliveryAt
            ? `Last delivery accepted ${formatTimestamp(delivery.lastDeliveryAt)}.`
            : 'Waiting for the first delivery.'}
      </p>
      <FormField label="Warn After No Deliveries For (Hours)" help="0 turns the warning off. The warning shows on Home, Troubleshoot and System Health.">
        {silenceHours === null ? (
          <span className="block text-[0.8rem] text-red-500">The current setting could not be read. Reload the page to try again.</span>
        ) : (
          <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); onSave(); }}>
            <div className="w-24">
              <Input value={value} inputMode="numeric" disabled={save.isPending} onChange={(e) => setDraft(e.target.value)} />
            </div>
            <Button type="submit" size="sm" variant="secondary" disabled={!dirty || save.isPending}>Save</Button>
          </form>
        )}
        {silenceHours !== null && !valid && <span className="mt-1 block text-[0.76rem] text-red-500">Enter a whole number from 0 to 168.</span>}
        {save.isError && <span className="mt-1 block text-[0.76rem] text-red-500">{(save.error as Error).message}</span>}
      </FormField>
    </div>
  );
}

function TokenSection({ label, hint, locked, lockedHint, hasToken, authEnabled, onSave, onClear, saving }: {
  label: string;
  hint: string;
  locked?: boolean;
  lockedHint?: string;
  hasToken: boolean;
  authEnabled: boolean;
  onSave: (token: string) => Promise<void>;
  onClear: () => Promise<void>;
  saving: boolean;
}) {
  const [token, setToken] = useState('');
  const [show, setShow] = useState(false);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  const changeToken = (value: string) => {
    setToken(value);
    if (!value) setShow(false);
  };
  const resetDraft = () => {
    setToken('');
    setShow(false);
  };
  const copyToken = async () => {
    if (!token) return;
    try {
      await navigator.clipboard.writeText(token);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      setCopied(false);
    }
  };
  const genToken = () => {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    setToken(Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(''));
    setShow(true);
  };
  const save = async () => {
    setError('');
    try {
      await onSave(token.trim());
      resetDraft(); setSaved(true); setTimeout(() => setSaved(false), 2000);
    } catch (e) { setError((e as Error).message || 'Failed to save'); }
  };
  const clear = async () => {
    setError('');
    try {
      await onClear();
      resetDraft(); setSaved(true); setTimeout(() => setSaved(false), 2000);
    } catch (e) { setError((e as Error).message || 'Failed'); }
  };

  return (
    <>
      <FormField
        label={label}
        help={locked
          ? (lockedHint || '')
          : hasToken
            ? 'A token is configured. Leave blank to keep it, enter a new one to replace it, or disable auth below.'
            : hint}
      >
        <div className="flex items-center gap-2">
          <div className="flex-1 min-w-0">
            <SecretInput
              value={token}
              onChange={changeToken}
              locked={locked}
              revealed={show}
              onRevealedChange={setShow}
              placeholder={locked ? '•••• from environment' : hasToken ? '•••• configured' : 'set a token...'}
              className="font-mono text-[0.82rem]"
              extra={(
                <button type="button" onClick={copyToken} title="Copy token" className="hover:text-netbird transition-all">
                  {copied ? <Check size={15} className="text-green-500" /> : <Copy size={15} />}
                </button>
              )}
            />
          </div>
          {!locked && <Button variant="secondary" onClick={genToken}>Generate</Button>}
        </div>
        {token && !locked && (
          <p className="mt-1.5 text-[0.78rem] text-amber-500">
            Copy this token now and paste it into NetBird - it won’t be shown again after you save.
          </p>
        )}
      </FormField>

      <div className="flex items-center gap-3 flex-wrap">
        {!locked && (
          <Button variant="primary" onClick={save} disabled={saving || !token.trim()}>
            {saving ? 'Saving...' : 'Save'}
          </Button>
        )}
        {!locked && hasToken && (
          <Button variant="secondary" onClick={clear} disabled={saving}>Disable Auth</Button>
        )}
        <Feedback saved={saved} error={error} />
        <StatusDot on={authEnabled}>{authEnabled ? 'Authentication enabled' : 'Open - no authentication'}</StatusDot>
      </div>
    </>
  );
}

function AutoConfigureCard({ mutation, confirmMessage, blurb, successNoun }: {
  mutation: { mutateAsync: () => Promise<AutoConfigureNbResult>; isPending: boolean };
  confirmMessage: string;
  blurb: string;
  successNoun: string;
}) {
  const confirm = useConfirm();
  const [result, setResult] = useState<{ created: boolean; url: string } | null>(null);
  const [error, setError] = useState('');

  const run = async () => {
    const ok = await confirm({
      title: 'Configure In NetBird?',
      message: confirmMessage,
      confirmText: 'Configure',
      danger: false,
    });
    if (!ok) return;
    setError(''); setResult(null);
    try {
      const out = await mutation.mutateAsync();
      setResult({ created: out.created, url: out.url });
    } catch (e) { setError((e as Error).message || 'Failed to configure NetBird'); }
  };

  return (
    <div className="rounded-md border border-nb-gray-900 bg-nb-gray-930/40 p-3.5 flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="text-[0.85rem] font-medium text-nb-gray-100">Set It Up Automatically</div>
          <p className="text-[0.78rem] text-nb-gray-400 mt-0.5">{blurb}</p>
        </div>
        <Button variant="primary" onClick={run} disabled={mutation.isPending} className="shrink-0">
          <Zap size={15} /> {mutation.isPending ? 'Configuring...' : 'Configure In NetBird Automatically'}
        </Button>
      </div>
      {result && (
        <Callout variant="success" icon={<Check size={16} className="shrink-0 relative top-[2px]" />}>
          <div className="font-medium">{successNoun} {result.created ? 'created' : 'updated'} in NetBird.</div>
          <div className="mt-0.5 break-all font-mono text-[0.76rem] opacity-80">{result.url}</div>
        </Callout>
      )}
      {error && <p className="text-sm text-red-500">{error}</p>}
    </div>
  );
}

const CARD = 'p-4 flex flex-col gap-4';

function PullCard({ title, description, checkTitle, checkHelp, apiName, query, mutation }: {
  title: string;
  description: ReactNode;
  checkTitle: string;
  checkHelp: ReactNode;
  apiName: string;
  query: { data?: TrafficPullStatus; isLoading: boolean };
  mutation: { mutate: (enabled: boolean) => void; isPending: boolean; isError: boolean; error: Error | null };
}) {
  const { data, isLoading } = query;
  return (
    <SettingsPanel className={CARD}>
      <PanelTitle className="mb-0" title={title} description={description}
        action={data && (data.enabled ? <Pill tone="green" dot="pulse">On</Pill> : <Pill tone="gray" dot="muted">Off</Pill>)} />

      {isLoading || !data ? <SettingsLoading /> : (
        <>
          <CheckRow boxed checked={!!data.enabled} disabled={mutation.isPending}
            onChange={(v) => mutation.mutate(v)} title={checkTitle} help={checkHelp} />
          {mutation.isError && (
            <p className="text-[0.8rem] text-red-500">Failed to save: {mutation.error?.message}</p>
          )}

          {data.enabled && data.unsupported ? (
            <p className="text-[0.8rem] text-amber-500">
              NetBird reported that the {apiName} API is not available on this account&apos;s plan. The app stops
              asking for an hour, then retries - no events are pulled meanwhile.
            </p>
          ) : (
            <p className="text-[0.8rem] text-nb-gray-400">
              {!data.enabled
                ? 'Disabled - no polling takes place.'
                : !data.lastRunAt
                  ? 'Enabled - waiting for the first pull.'
                  : `Last pull ${formatTimestamp(data.lastRunAt)} - ${data.lastCount.toLocaleString()} ${data.lastCount === 1 ? 'event' : 'events'} ingested.`}
              {data.enabled && data.lastError && <span className="text-red-500"> Last error: {data.lastError}</span>}
            </p>
          )}
        </>
      )}
    </SettingsPanel>
  );
}

function TrafficPullCard() {
  return (
    <PullCard
      title="Traffic Events API Pull"
      description="A fallback for accounts whose plan has no event streaming - the app reads the traffic events straight from the NetBird API on a schedule."
      checkTitle="Pull Traffic Events From The API"
      checkHelp="For accounts without event streaming - polls NetBird every 5 minutes and stores the events locally. NetBird keeps only the recent ~48 hours, so history accumulates from the moment this is enabled. Keep this OFF if the streaming webhook above is configured, to avoid duplicate ingestion paths."
      apiName="traffic events"
      query={useTrafficPull()}
      mutation={useSetTrafficPull()}
    />
  );
}

function AuditPullCard() {
  return (
    <PullCard
      title="Audit Events API Pull"
      description="A fallback for accounts whose plan has no event streaming - the app reads NetBird's audit/admin events straight from the API on a schedule."
      checkTitle="Pull Audit Events From The API"
      checkHelp="For accounts without event streaming - polls NetBird every 5 minutes and stores audit events locally. The first run backfills silently (no Telegram spam); new events after that notify normally. Keep this OFF if the Account Notifications / streaming webhook above already delivers these events, to avoid duplicate ingestion."
      apiName="audit events"
      query={useAuditPull()}
      mutation={useSetAuditPull()}
    />
  );
}

const NOTIF_CONFIRM = 'This (re)generates the notifications ingest token and creates or updates the Account Notifications webhook channel in the current NetBird account, subscribed to all event types and pointed at this app. An existing channel is updated in place.';

export function Webhook() {
  const { data, isLoading } = useWebhookConfig();
  const { data: nbStatus, isLoading: nbStatusLoading } = useNetbirdWebhookStatus();
  const save = useSaveWebhook();
  const autoEvents = useAutoConfigureNbEvents();
  const autoNotif = useAutoConfigureNbNotifications();

  const endpoint = useMemo(() => {
    const e = data?.endpoint || '/api/webhook';
    return e.startsWith('/') ? window.location.origin + e : e;
  }, [data?.endpoint]);
  const notifEndpoint = useMemo(() => toNotifEndpoint(endpoint), [endpoint]);
  const eventsConfirm = eventsConfirmText(isTenantEndpoint(endpoint));

  return (
    <div className="max-w-2xl">
      <Intro>
        Two separate receivers, each with its own optional Bearer token - the channels are unrelated, so a token
        for one never grants access to the other. Tokens are stored on the server and never shown again. Each
        account has its own endpoint URLs and tokens: while managing a tenant, its links carry the tenant id in
        the path, so that tenant's NetBird posts straight into the tenant's own data. The third card is the
        opposite direction - the app polling NetBird - for accounts whose plan has no event streaming at all.
      </Intro>
      {isLoading || !data ? <SettingsLoading /> : (
        <div className="flex flex-col gap-4">
          <SettingsPanel className={CARD}>
            <PanelTitle className="mb-0" title="Activity Events"
              description="Traffic + admin activity. Point NetBird → Settings → Event Streaming (Generic HTTP) here."
              action={<IngestStatus status={nbStatus?.eventStreaming} loading={nbStatusLoading} lastAt={data.eventsLastAt} delivery={nbStatus?.delivery} />} />
            {!nbStatusLoading && <DeliveryHealth delivery={nbStatus?.delivery} silenceHours={data.silenceHours} />}
            <AutoConfigureCard
              mutation={autoEvents}
              confirmMessage={eventsConfirm}
              blurb="Let this app create or update the Generic HTTP event-streaming integration in NetBird for you - no manual copying."
              successNoun="Event streaming integration"
            />
            <p className="text-[0.78rem] text-nb-gray-400 -mb-1">
              Or configure NetBird manually with the endpoint and token below:
            </p>
            <FormField label="Endpoint URL">
              <Input value={endpoint} readOnly onFocus={(e) => e.currentTarget.select()} className="font-mono text-[0.82rem]" />
            </FormField>
            <TokenSection
              label="Bearer Token"
              hint="Optional. Set a token to require NetBird to authenticate; with no token, posts are accepted unauthenticated."
              locked={!!data.tokenFromEnv}
              lockedHint="Managed by the WEBHOOK_AUTH_TOKEN environment variable - edit it in your deployment config, not here."
              hasToken={data.hasToken}
              authEnabled={data.authEnabled}
              saving={save.isPending}
              onSave={async (t) => { await save.mutateAsync({ token: t }); }}
              onClear={async () => { await save.mutateAsync({ clear: true }); }}
            />
          </SettingsPanel>

          <SettingsPanel className={CARD}>
            <PanelTitle className="mb-0" title="Account Notifications"
              description="Routing peer down/deleted, pending approvals, IdP/EDR sync problems - they reach the Telegram alerts topic, the Troubleshoot page and the dashboard. Point NetBird → Settings → Notifications → Webhook here, with this section’s own token."
              action={<IngestStatus status={nbStatus?.notifications} loading={nbStatusLoading} lastAt={data.notifLastAt} />} />
            <AutoConfigureCard
              mutation={autoNotif}
              confirmMessage={NOTIF_CONFIRM}
              blurb="Let this app create the token and the NetBird webhook channel for you - no manual copying."
              successNoun="Webhook channel"
            />
            <p className="text-[0.78rem] text-nb-gray-400 -mb-1">
              Or configure NetBird manually with the endpoint and token below:
            </p>
            <FormField label="Endpoint URL">
              <Input value={notifEndpoint} readOnly onFocus={(e) => e.currentTarget.select()} className="font-mono text-[0.82rem]" />
            </FormField>
            <TokenSection
              label="Bearer Token"
              hint="Optional. Independent from the events token - set a token to require NetBird to authenticate; with no token, posts are accepted unauthenticated."
              hasToken={data.hasNotifToken}
              authEnabled={data.notifAuthEnabled}
              saving={save.isPending}
              onSave={async (t) => { await save.mutateAsync({ notifToken: t }); }}
              onClear={async () => { await save.mutateAsync({ clearNotif: true }); }}
            />
          </SettingsPanel>

          <TrafficPullCard />
          <AuditPullCard />
        </div>
      )}
    </div>
  );
}

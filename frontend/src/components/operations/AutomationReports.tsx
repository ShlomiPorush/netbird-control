import type { ReactNode } from 'react';
import { AlertTriangle, Ban, CheckCircle2, CircleDashed, Lightbulb, Loader2, ScrollText, XCircle } from 'lucide-react';
import { Callout } from '@nb/components/Callout';
import CopyToClipboardText from '@nb/components/CopyToClipboardText';
import { cn } from '@nb/utils/helpers';
import { SmallBadge } from '@/components/access/AccessCells';
import {
  addressSuggestions, buildSteps, isPortTest, portRunChips, relTime, runChips, statusLabel, statusVariant, testBanner, type StepStatus,
} from '@/lib/automationView';
import { useAutomationRuns } from '@/lib/queries';
import type { AutomationKind, AutomationRun, AutomationTestResult, PortSourceTest } from '@/lib/types';

const STEP_ICON: Record<StepStatus, ReactNode> = {
  ok: <CheckCircle2 size={16} className="text-green-500 shrink-0" />,
  fail: <XCircle size={16} className="text-red-500 shrink-0" />,
  warn: <AlertTriangle size={16} className="text-yellow-500 shrink-0" />,
  skip: <CircleDashed size={16} className="text-nb-gray-500 shrink-0" />,
};

const BANNER_ICON = {
  error: <XCircle size={18} className="shrink-0 text-red-500" />,
  warning: <AlertTriangle size={18} className="shrink-0 text-yellow-500" />,
  success: <CheckCircle2 size={18} className="shrink-0 text-green-500" />,
};

export function Tip({ children }: { children: ReactNode }) {
  return (
    <Callout variant="warning" icon={<Lightbulb size={15} className="shrink-0 relative top-[2px]" />}>
      <div>{children}</div>
    </Callout>
  );
}

function Code({ children }: { children: ReactNode }) {
  return <code className="px-1.5 py-0.5 rounded-sm bg-nb-gray-900 text-xs text-nb-gray-200">{children}</code>;
}

export function Pending({ children }: { children: string }) {
  return (
    <div className="flex items-center justify-center gap-2.5 py-10 text-sm text-nb-gray-400">
      <Loader2 size={16} className="animate-spin" /> {children}
    </div>
  );
}

function SourceFields({ fields }: { fields?: string[] }) {
  if (!fields?.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs text-nb-gray-400">Fields in the source:</span>
      {fields.map((f) => <Code key={f}>{f}</Code>)}
    </div>
  );
}

function RawResponse({ text }: { text?: string }) {
  if (!text) return null;
  return (
    <details className="text-xs">
      <summary className="cursor-pointer text-nb-gray-400 hover:text-nb-gray-200">Show Raw Response</summary>
      <pre className="mt-1.5 max-h-32 overflow-auto rounded-sm bg-nb-gray-930 p-2 font-mono whitespace-pre-wrap text-nb-gray-300">{text}</pre>
    </details>
  );
}

function PortSourceReport({ result }: { result: PortSourceTest }) {
  const issues = result.issues || [];
  const tone = !result.ok ? 'error' : issues.length ? 'warning' : 'success';
  const title = !result.ok ? "Couldn't read the source" : issues.length ? 'Connected - some records need fixing' : 'All good!';
  return (
    <div className="flex flex-col gap-3 min-w-0" data-testid="automation-test-report">
      <Callout variant={tone} icon={BANNER_ICON[tone]}>
        <div className="min-w-0">
          <div className="font-medium">{title}</div>
          <div className="break-words">
            {result.ok ? `${result.records} record(s) on ${result.addresses} address(es) are ready to sync.` : result.error}
          </div>
        </div>
      </Callout>
      <SourceFields fields={result.availableFields} />
      {issues.length > 0 && (
        <ul className="max-h-48 overflow-auto rounded-md border border-nb-gray-900 divide-y divide-nb-gray-900">
          {issues.map((i, n) => (
            <li key={`${i.id}-${n}`} className="px-3 py-2 text-sm">
              <div className="text-nb-gray-100 break-words">{i.name || i.id || i.value}</div>
              {i.value && <div className="font-mono text-xs text-nb-gray-400 break-all">{i.value}</div>}
              <div className="text-xs text-yellow-500">{i.reason}</div>
            </li>
          ))}
        </ul>
      )}
      {!result.ok && <RawResponse text={result.rawSnippet} />}
    </div>
  );
}

export function TestReport({ result }: { result: AutomationTestResult | PortSourceTest }) {
  return isPortTest(result) ? <PortSourceReport result={result} /> : <AddressTestReport result={result} />;
}

function AddressTestReport({ result }: { result: AutomationTestResult }) {
  const steps = buildSteps(result);
  const banner = testBanner(result);
  const suggestions = addressSuggestions(result);

  return (
    <div className="flex flex-col gap-3 min-w-0" data-testid="automation-test-report">
      <Callout variant={banner.tone} icon={BANNER_ICON[banner.tone]}>
        <div className="min-w-0">
          <div className="font-medium">{banner.title}</div>
          <div className="break-words">{banner.sub}</div>
        </div>
      </Callout>

      <div className="rounded-md border border-nb-gray-900 divide-y divide-nb-gray-900">
        {steps.map((s) => (
          <div key={s.label} className="flex items-center gap-2.5 px-3 py-2 min-w-0">
            {STEP_ICON[s.status]}
            <span className={cn('text-sm', s.status === 'fail' ? 'font-medium text-nb-gray-100' : s.status === 'skip' ? 'text-nb-gray-500' : 'text-nb-gray-200')}>{s.label}</span>
            {s.detail && <span className="ml-auto text-right text-xs text-nb-gray-400 break-words min-w-0">{s.detail}</span>}
          </div>
        ))}
      </div>

      <SourceFields fields={result.availableFields} />

      {!!suggestions.length && (
        <Tip>
          <b>Tip:</b> the Address field looks off. Try mapping it to{' '}
          {suggestions.map((f, i) => <span key={f}><Code>{f}</Code>{i < suggestions.length - 1 ? ' or ' : ''}</span>)}.
        </Tip>
      )}

      {!!result.preview?.length && (
        <div className="rounded-md border border-nb-gray-900 overflow-hidden">
          <div className="px-3 py-1.5 text-[0.7rem] uppercase tracking-wide text-nb-gray-400 bg-nb-gray-930/60 border-b border-nb-gray-900">
            Preview - first {result.preview.length}
          </div>
          <table className="w-full text-xs">
            <tbody>
              {result.preview.map((p, i) => (
                <tr key={`${p.key}-${i}`} className={cn('border-t border-nb-gray-900 first:border-t-0', !p.valid ? 'bg-red-500/5' : p.blocked && 'bg-yellow-500/5')}>
                  <td className="px-3 py-1.5 w-5">
                    {!p.valid ? <AlertTriangle size={13} className="text-red-500" /> : p.blocked ? <Ban size={13} className="text-yellow-500" /> : <CheckCircle2 size={13} className="text-green-500" />}
                  </td>
                  <td className="px-2 py-1.5 font-mono">
                    {!p.valid ? (
                      <span className="text-red-500" title={p.reason}>{p.address || '(empty)'} <span className="text-[0.7rem]">({p.reason})</span></span>
                    ) : p.blocked ? (
                      <span className="text-yellow-500" title={`On the blocklist${p.blockedBy ? `: ${p.blockedBy}` : ''} - the sync will skip it`}>
                        {p.address} <span className="text-[0.7rem]">(blocked{p.blockedBy ? `: ${p.blockedBy}` : ''})</span>
                      </span>
                    ) : (
                      <CopyToClipboardText><span className="text-nb-gray-200">{p.address || '-'}</span></CopyToClipboardText>
                    )}
                  </td>
                  <td className="px-2 py-1.5 text-nb-gray-300 truncate max-w-[160px]">{p.name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!!result.blocked && (
        <Tip>
          <b>{result.blocked} address(es) are on the blocklist</b> for this network - the sync will skip them (they won't be created). Remove them from <b>Operations → Blocklist</b> if they should sync.
        </Tip>
      )}
      {!!result.duplicates?.keys && (
        <Tip>
          <b>Heads up:</b> {result.duplicates.keys} duplicate key value(s). Pick a Key field that's unique per item, or resources may churn (disable + recreate) each sync.
        </Tip>
      )}
      {result.error && <RawResponse text={result.rawSnippet} />}
    </div>
  );
}

const RUN_TITLES: Record<string, string> = { manual: 'Manual Sync', approval: 'Approved Sync' };

function RunCard({ r, kind }: { r: AutomationRun; kind: AutomationKind }) {
  const dot = r.status === 'ok' ? 'bg-green-500' : r.status === 'error' ? 'bg-red-500' : r.status === 'warning' ? 'bg-yellow-500' : 'bg-nb-gray-500';
  const chips = kind === 'ports' ? portRunChips(r) : runChips(r);
  return (
    <div className="rounded-md border border-nb-gray-900 bg-nb-gray-940/40 p-3 min-w-0" data-testid="automation-run">
      <div className="flex items-center gap-2">
        <span className={cn('h-2 w-2 rounded-full shrink-0', dot)} />
        <span className="text-sm font-medium text-nb-gray-100">{RUN_TITLES[r.trigger] || 'Scheduled Sync'}</span>
        {r.status && r.status !== 'ok' && <SmallBadge variant={statusVariant(r.status)}>{statusLabel(r.status)}</SmallBadge>}
        <span className="ml-auto text-xs text-nb-gray-400" title={r.startedAt}>{relTime(r.startedAt)}</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {chips.length
          ? chips.map((c) => <SmallBadge key={c.label} variant={c.variant}>{c.label}</SmallBadge>)
          : <span className="text-xs text-nb-gray-400">No changes.</span>}
      </div>
      {(r.errors?.length || r.error) && (
        <Callout variant={kind === 'ports' && r.status === 'warning' ? 'warning' : 'error'} className="mt-2">
          {r.errors?.length
            ? <ul className="list-disc ml-4 space-y-0.5">{r.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
            : <span>{r.error}</span>}
        </Callout>
      )}
    </div>
  );
}

export function RunHistory({ id, kind }: { id: number; kind: AutomationKind }) {
  const { data, isPending } = useAutomationRuns(id);
  if (isPending) return <Pending>Loading runs...</Pending>;
  const runs = data || [];
  if (!runs.length) {
    return (
      <div className="flex flex-col items-center gap-1.5 py-8 text-center">
        <ScrollText size={22} className="text-nb-gray-500" />
        <div className="text-sm text-nb-gray-400">No runs yet - hit <b>Sync Now</b> to make the first one.</div>
      </div>
    );
  }
  return <div className="flex flex-col gap-2">{runs.map((r) => <RunCard key={r.id} r={r} kind={kind} />)}</div>;
}

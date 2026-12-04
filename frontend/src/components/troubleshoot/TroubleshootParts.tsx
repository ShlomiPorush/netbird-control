import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Check, CheckCircle2, ExternalLinkIcon, Loader2, Plus, X, XCircle } from 'lucide-react';
import Button, { buttonVariants } from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import InlineLink from '@nb/components/InlineLink';
import { cn } from '@nb/utils/helpers';
import { SmallBadge } from '@/components/access/AccessCells';
import { DOT, incidentStatusLabel, useCloudStatusAlert } from '@/components/admin/CloudStatus';
import { INGESTION_SETTINGS_PATH, ingestionProblemText } from '@/components/IngestionProblems';
import { formatTimestamp } from '@/lib/logfmt';
import { progressPercent, stepText, type Step, type Verdict, type VerdictTone } from '@/lib/troubleshootView';
import type { DiagCheck, IngestionProblem, NbNotice } from '@/lib/types';

const STATUS_PAGE = 'https://status.netbird.io/';
const CALLOUT_ICON = 'shrink-0 relative top-[3px]';

export function CloudStatusNotice() {
  const { enabled, known, alert } = useCloudStatusAlert();
  if (!enabled) return null;
  if (!alert) {
    return (
      <div
        className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-md border border-nb-gray-900 bg-nb-gray-940/40 px-4 py-2.5 text-sm"
        data-testid="troubleshoot-cloud-quiet"
      >
        <span className="flex min-w-0 items-start gap-2">
          <span className={cn('mt-1.5 h-2 w-2 rounded-full shrink-0', known ? DOT.ok : DOT.unknown)} />
          <span className="min-w-0 text-nb-gray-100">
            {known ? 'NetBird Cloud: No Known Issues' : 'NetBird Cloud: Status Unknown (the status page could not be read)'}
          </span>
        </span>
        <InlineLink href={STATUS_PAGE} target="_blank" className="text-xs">status.netbird.io <ExternalLinkIcon size={12} /></InlineLink>
      </div>
    );
  }
  return (
    <Callout
      variant={alert.bad ? 'error' : 'warning'}
      icon={<AlertTriangle size={14} className={CALLOUT_ICON} />}
      className="[&>div]:flex-1 [&>div]:min-w-0"
      data-testid="troubleshoot-cloud-status"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="font-medium">{alert.title}</span>
        <InlineLink href={alert.pageUrl} target="_blank">status.netbird.io <ExternalLinkIcon size={12} /></InlineLink>
      </div>
      {alert.affected && <div className="mt-1">Affected: {alert.affected}</div>}
      {alert.incidents.map((i) => (
        <div key={i.id} className="mt-3">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium">{i.name}</span>
            {i.status && (
              <SmallBadge variant={i.impact === 'major' || i.impact === 'critical' ? 'red' : 'yellow'}>{incidentStatusLabel(i.status)}</SmallBadge>
            )}
          </div>
          {i.latestUpdate && <div className="mt-0.5 line-clamp-2">{i.latestUpdate}</div>}
          <div className="mt-0.5 text-xs opacity-80">
            {i.startedAt && <>Started {formatTimestamp(i.startedAt)} · </>}
            <InlineLink href={i.url} target="_blank">Details <ExternalLinkIcon size={12} /></InlineLink>
          </div>
        </div>
      ))}
    </Callout>
  );
}

export function KnownIssues({ problems, notices, canDismiss, dismissing, onDismiss }: {
  problems: IngestionProblem[];
  notices: NbNotice[];
  canDismiss: boolean;
  dismissing: boolean;
  onDismiss: (id: number) => void;
}) {
  if (!problems.length && !notices.length) return null;
  return (
    <Callout
      variant="warning"
      icon={<AlertTriangle size={14} className={CALLOUT_ICON} />}
      className="[&>div]:flex-1 [&>div]:min-w-0"
      data-testid="troubleshoot-known-issues"
    >
      <div className="font-medium">Known Issues Right Now</div>
      {problems.map((p) => {
        const { title, detail } = ingestionProblemText(p);
        return (
          <div key={`ingest-${p.kind}`} className="mt-1.5 break-words">
            <span className="font-medium">{title}</span> · {detail}{' '}
            <InlineLink href={INGESTION_SETTINGS_PATH} className="underline">Settings</InlineLink>
          </div>
        );
      })}
      {notices.map((n, i) => (
        <div key={n.id || i} className="mt-1.5 flex items-start gap-2">
          <span className="min-w-0 flex-1 break-words">
            <span className="font-medium">{n.event}</span>{n.peerName ? ` - ${n.peerName}` : ''}
            {n.message && n.message !== n.event ? ` · ${n.message}` : ''}
            <span className="opacity-70"> · {formatTimestamp(n.at)}</span>
          </span>
          {canDismiss && n.id && (
            <button
              type="button"
              title="Ignore - hide this notice for everyone"
              aria-label="Ignore this notice"
              disabled={dismissing}
              onClick={() => onDismiss(n.id)}
              className="-m-1.5 shrink-0 p-1.5 opacity-70 hover:opacity-100 hover:text-red-500 transition-colors disabled:opacity-40"
            >
              <X size={14} />
            </button>
          )}
        </div>
      ))}
      {notices.length > 0 && (
        <p className="mt-2 text-xs opacity-80">
          Reported by NetBird itself. If your problem involves one of these, it is already known - no need to dig further.
        </p>
      )}
    </Callout>
  );
}

export function RunProgress({ steps }: { steps: Step[] }) {
  return (
    <div className="rounded-md border border-nb-gray-900 bg-nb-gray-940 p-5 min-w-0" data-testid="troubleshoot-progress">
      <div className="h-1.5 rounded-full bg-nb-gray-900 overflow-hidden mb-3">
        <div className="h-full rounded-full bg-netbird transition-all duration-500" style={{ width: `${progressPercent(steps)}%` }} />
      </div>
      {steps.map((s) => (
        <div key={s.key} className="flex items-center gap-2.5 py-1">
          {s.done
            ? <Check size={15} className="shrink-0 text-green-500" />
            : <Loader2 size={15} className="shrink-0 text-netbird animate-spin" />}
          <span className={cn('text-sm', s.done ? 'text-nb-gray-400' : 'text-nb-gray-100')}>{stepText(s)}</span>
        </div>
      ))}
    </div>
  );
}

const VERDICT_STYLE: Record<VerdictTone, { variant: 'error' | 'warning' | 'success'; icon: ReactNode }> = {
  bad: { variant: 'error', icon: <XCircle size={14} className={CALLOUT_ICON} /> },
  warn: { variant: 'warning', icon: <AlertTriangle size={14} className={CALLOUT_ICON} /> },
  ok: { variant: 'success', icon: <CheckCircle2 size={14} className={CALLOUT_ICON} /> },
};

export function VerdictCallout({ verdict, showButton, canAdd, rechecking, onAdd, problems }: {
  verdict: Verdict;
  showButton: boolean;
  canAdd: boolean;
  rechecking: boolean;
  onAdd: () => void;
  problems: DiagCheck[];
}) {
  const style = VERDICT_STYLE[verdict.tone];
  return (
    <Callout variant={style.variant} icon={style.icon} className="[&>div]:flex-1 [&>div]:min-w-0" data-testid="troubleshoot-verdict">
      <div className="text-[0.95rem] font-medium">{verdict.headline}</div>
      <p className="mt-1">{verdict.todo}</p>
      {verdict.button && showButton && (
        <div className="mt-3">
          <Link to={verdict.button.to} className={cn(buttonVariants({ variant: 'primary', size: 'sm', border: 1, rounded: true }), 'inline-flex')}>
            {verdict.button.label}
          </Link>
        </div>
      )}
      {canAdd && verdict.coverage && (
        <div className="mt-3">
          <p>You can add this address to a network you manage, so it goes through NetBird.</p>
          <Button variant="primary" size="sm" className="mt-2" disabled={rechecking} onClick={onAdd}>
            <Plus size={14} /> Add As Resource
          </Button>
        </div>
      )}
      {rechecking && (
        <p className="mt-3 inline-flex items-center gap-2">
          <Loader2 size={14} className="animate-spin" /> Checking the address again…
        </p>
      )}
      {problems.length > 0 && (
        <div className="mt-3 pt-2.5 border-t border-current/20">
          <div className="text-[0.68rem] uppercase tracking-wide opacity-80 mb-1">Details</div>
          {problems.map((c) => (
            <div key={c.key + c.label} className="text-xs mt-0.5 break-words">
              <span className="font-medium">{c.label}:</span> {c.detail}
            </div>
          ))}
        </div>
      )}
    </Callout>
  );
}

const STATUS_VARIANT: Record<DiagCheck['status'], 'green' | 'yellow' | 'red' | 'gray'> = {
  PASS: 'green', WARN: 'yellow', FAIL: 'red', INFO: 'gray',
};

export function CheckRow({ c }: { c: DiagCheck }) {
  return (
    <div className="flex items-start gap-3 py-2.5 border-b border-nb-gray-900 last:border-0">
      <SmallBadge variant={STATUS_VARIANT[c.status]} className="w-14 shrink-0 justify-center text-[0.7rem] font-semibold tracking-wide">
        {c.status}
      </SmallBadge>
      <div className="min-w-0">
        <div className="text-sm font-medium text-nb-gray-100">{c.label}</div>
        <div className="text-[0.82rem] text-nb-gray-400 break-words">
          {c.detail}
          {c.at && <span className="text-nb-gray-500"> · {formatTimestamp(c.at)}</span>}
        </div>
      </div>
    </div>
  );
}

export function DetailSection({ icon, title, children, testId }: { icon: ReactNode; title: string; children: ReactNode; testId?: string }) {
  return (
    <section className="rounded-md border border-nb-gray-900 bg-nb-gray-940 p-5 min-w-0" data-testid={testId}>
      <h2 className="flex items-center gap-2 text-sm font-medium text-nb-gray-100 mb-1">
        <span className="shrink-0 text-nb-gray-400">{icon}</span>
        <span className="min-w-0 break-words">{title}</span>
      </h2>
      {children}
    </section>
  );
}

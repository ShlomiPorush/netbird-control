import { useMemo, useState } from 'react';
import { CheckCircle2, Download, ListChecks } from 'lucide-react';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import { Input } from '@nb/components/Input';
import { Modal, ModalContent, ModalFooter } from '@nb/components/modal/Modal';
import ModalHeader from '@nb/components/modal/ModalHeader';
import { cn } from '@nb/utils/helpers';
import { SmallBadge } from '@/components/access/AccessCells';
import { Pending } from '@/components/operations/AutomationReports';
import { ApiError } from '@/lib/api';
import { dryRunFileName } from '@/lib/automationView';
import { downloadCsvText } from '@/lib/downloadCsv';
import { useApproveAutomation } from '@/lib/mutations';
import {
  PORT_ACTIONS, filterPortRows, hasPortChanges, portActionCounts, portCountText, portReviewCsv, portReviewRows, portsText,
  type PortAction, type PortReviewRow,
} from '@/lib/portReview';
import { usePortPlan } from '@/lib/queries';
import type { Automation, AutomationRunResult, PortPlan } from '@/lib/types';

export type ReviewTarget = Pick<Automation, 'id' | 'name' | 'enabled' | 'lastRunAt'>;

const ACTION_META = new Map(PORT_ACTIONS.map((a) => [a.key, a]));

function RowDetails({ row }: { row: PortReviewRow }) {
  const count = portCountText(row.ports);
  const named = row.servers.filter((s) => s.name || s.id);
  return (
    <div className="flex flex-col gap-0.5 min-w-0">
      {count && <span className="text-nb-gray-100">{count}</span>}
      {!row.ports.includes('all') && row.ports.length > 0 && (
        <span className="font-mono text-xs text-nb-gray-400 break-words">{portsText(row.ports)}</span>
      )}
      {row.note && <span className={cn('text-xs', row.action === 'fix' ? 'text-yellow-500' : 'text-nb-gray-400')}>{row.note}</span>}
      {named.length > 0 && (
        <details className="text-xs text-nb-gray-400">
          <summary className="cursor-pointer w-fit hover:text-nb-gray-200">Show Servers ({named.length})</summary>
          <ul className="mt-1 flex flex-col gap-0.5">
            {named.map((s, i) => (
              <li key={`${s.id}-${s.port}-${i}`} className="break-words">
                {s.port !== 'all' && <span className="font-mono text-nb-gray-300">{s.port} </span>}{s.name || s.id}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function ReviewRow({ row }: { row: PortReviewRow }) {
  const meta = ACTION_META.get(row.action)!;
  return (
    <li className="grid grid-cols-1 sm:grid-cols-[9rem_minmax(0,1fr)_minmax(0,1fr)] gap-x-4 gap-y-2 px-3 py-2.5 text-sm">
      <SmallBadge variant={meta.variant} className="self-start">{meta.label}</SmallBadge>
      <div className="min-w-0">
        <div className="text-nb-gray-100 break-words">{row.title}</div>
        {row.address && row.address !== row.title && <div className="font-mono text-xs text-nb-gray-400 break-all">{row.address}</div>}
        {row.place && <div className="text-xs text-nb-gray-400 break-words">{row.place}</div>}
      </div>
      <RowDetails row={row} />
    </li>
  );
}

function PlanReport({ plan, rows }: { plan: PortPlan; rows: PortReviewRow[] }) {
  const [filter, setFilter] = useState<PortAction | null>(null);
  const [q, setQ] = useState('');
  const counts = useMemo(() => portActionCounts(rows), [rows]);
  const active = filter && counts[filter] ? filter : null;
  const visible = useMemo(() => filterPortRows(rows, active, q), [rows, active, q]);

  return (
    <div className="flex flex-col gap-3 min-w-0">
      {plan.overLimit && (
        <Callout variant="warning">
          This closes {plan.closeUnits} of {plan.openUnits} open ports, more than the limit of this integration. Approve only if you expect it.
        </Callout>
      )}
      {!hasPortChanges(rows) && (
        <Callout variant="success" icon={<CheckCircle2 size={15} className="shrink-0 relative top-[2px]" />}>
          There is nothing to open or close right now.
        </Callout>
      )}
      <div className="flex flex-wrap items-center gap-1.5" data-testid="port-review-summary">
        {PORT_ACTIONS.filter((a) => counts[a.key]).map((a) => (
          <button
            key={a.key}
            type="button"
            aria-pressed={active === a.key}
            onClick={() => setFilter(active === a.key ? null : a.key)}
            className={cn('rounded-md transition-all', active === a.key ? 'ring-2 ring-netbird' : active ? 'opacity-50' : '')}
          >
            <SmallBadge variant={a.variant}>{a.label}: {counts[a.key]}</SmallBadge>
          </button>
        ))}
        {active && <button type="button" onClick={() => setFilter(null)} className="ml-1 text-xs text-nb-gray-400 hover:underline">Show All</button>}
      </div>
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, address, port or server..." aria-label="Search the changes" />
      <div className="max-h-[420px] overflow-auto rounded-md border border-nb-gray-900" data-testid="port-review-rows">
        {visible.length
          ? <ul className="divide-y divide-nb-gray-900">{visible.map((r, i) => <ReviewRow key={`${r.action}-${r.address}-${i}`} row={r} />)}</ul>
          : <p className="px-3 py-4 text-sm text-nb-gray-400">Nothing matches the current filter.</p>}
      </div>
    </div>
  );
}

export function PortReviewModal({ automation, onApproved, onClose }: {
  automation: ReviewTarget;
  onApproved: (r: AutomationRunResult) => void;
  onClose: () => void;
}) {
  const { data: plan, error, isFetching, refetch } = usePortPlan(automation.id);
  const approve = useApproveAutomation();
  const [problem, setProblem] = useState('');
  const rows = useMemo(() => (plan ? portReviewRows(plan) : []), [plan]);
  const ready = !!plan && !isFetching && !error;
  const nothingToDo = automation.enabled && !hasPortChanges(rows);

  const submit = async () => {
    if (!plan) return;
    setProblem('');
    try {
      onApproved(await approve.mutateAsync({ id: automation.id, planId: plan.planId }));
    } catch (e) {
      setProblem((e as Error).message);
      if (e instanceof ApiError && e.code === 'PLAN_CHANGED') void refetch();
    }
  };

  return (
    <Modal open onOpenChange={(open) => { if (!open && !approve.isPending) onClose(); }}>
      <ModalContent maxWidthClass="max-w-4xl" data-testid="port-review-modal">
        <ModalHeader
          icon={<ListChecks size={18} />}
          title={automation.lastRunAt ? 'Review Changes' : 'Review First Sync'}
          description={automation.enabled
            ? `${automation.name} - what changes when you apply it.`
            : `${automation.name} - nothing changes until you approve.`}
          color="netbird"
        />
        <div className="px-8 pb-6 flex flex-col gap-3 min-w-0">
          {problem && <Callout variant="error">{problem}</Callout>}
          {isFetching ? <Pending>Comparing the list with NetBird...</Pending>
            : error ? <Callout variant="error">{error.message}</Callout>
              : plan && <PlanReport plan={plan} rows={rows} />}
        </div>
        <ModalFooter className="items-center">
          <div className="flex flex-wrap gap-3 w-full justify-end">
            {ready ? (
              <Button variant="secondary" onClick={() => downloadCsvText(portReviewCsv(rows), dryRunFileName(automation.name))} data-testid="port-review-export">
                <Download size={14} /> Export CSV
              </Button>
            ) : error && !isFetching && <Button variant="secondary" onClick={() => void refetch()}>Try Again</Button>}
            <Button variant="secondary" onClick={onClose} disabled={approve.isPending}>{nothingToDo ? 'Close' : 'Not Now'}</Button>
            {!nothingToDo && (
              <Button variant="primary" onClick={() => void submit()} disabled={!ready || approve.isPending} data-testid="port-review-approve">
                {approve.isPending ? 'Applying...' : automation.enabled ? 'Apply Now' : 'Approve And Enable'}
              </Button>
            )}
          </div>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FlaskConical } from 'lucide-react';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import { Input } from '@nb/components/Input';
import { Modal, ModalContent, ModalFooter } from '@nb/components/modal/Modal';
import ModalHeader from '@nb/components/modal/ModalHeader';
import { cn } from '@nb/utils/helpers';
import { SmallBadge } from '@/components/access/AccessCells';
import { Pending } from '@/components/operations/AutomationReports';
import {
  DRY_ACTION_META, DRY_ACTION_ORDER, dryActionLabel, dryRunCsv, dryRunFileName, dryRunNoChanges, dryRunRows, showDryRunKey,
} from '@/lib/automationView';
import { ApiError } from '@/lib/api';
import { downloadCsvText } from '@/lib/downloadCsv';
import { useApproveAutomation } from '@/lib/mutations';
import type { Automation, AutomationRunResult, DryRunResult } from '@/lib/types';

const PER_PAGE = 100;

function Strong({ children }: { children: React.ReactNode }) {
  return <b className="text-nb-gray-100">{children}</b>;
}

function DryRunReport({ result }: { result: DryRunResult }) {
  const [filter, setFilter] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const rows = useMemo(() => dryRunRows(result, filter, q), [result, filter, q]);
  const totalPages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
  const pageRows = rows.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  if (result.emptySource) {
    return <Callout variant="warning" icon={<AlertTriangle size={15} className="shrink-0 relative top-[2px]" />}>{result.warn}</Callout>;
  }

  return (
    <div className="flex flex-col gap-3 min-w-0">
      {result.overLimit && (
        <Callout variant="warning">
          This {result.detaching ? 'removes, moves or detaches the Access Profile from' : 'removes or moves'} {result.removing} of {result.removable} resources, more than the limit of this integration. Apply only if you expect it.
        </Callout>
      )}
      {result.firstUpdate && (
        <Callout variant="warning">
          This updates or recreates {result.updating} existing resource(s) for the first time. Nothing changes until you press Apply Now.
        </Callout>
      )}
      {dryRunNoChanges(result) && (
        <Callout variant="success" icon={<CheckCircle2 size={15} className="shrink-0 relative top-[2px]" />}>
          In sync - a run right now would change nothing.
        </Callout>
      )}
      <div className="flex flex-wrap items-center gap-1.5" data-testid="dry-run-summary">
        {DRY_ACTION_ORDER.filter((k) => result.summary[k]).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={filter === k}
            onClick={() => { setFilter(filter === k ? null : k); setPage(1); }}
            className={cn('rounded-md transition-all', filter === k ? 'ring-2 ring-netbird' : filter ? 'opacity-50' : '')}
          >
            <SmallBadge variant={DRY_ACTION_META[k].variant}>{DRY_ACTION_META[k].label}: {result.summary[k]}</SmallBadge>
          </button>
        ))}
        {filter && <button type="button" onClick={() => setFilter(null)} className="ml-1 text-xs text-nb-gray-400 hover:underline">Show All</button>}
      </div>
      <Input
        value={q}
        onChange={(e) => { setQ(e.target.value); setPage(1); }}
        placeholder="Search name, address, key, description or note..."
        aria-label="Search the dry run"
      />
      <div className="max-h-[420px] overflow-auto rounded-md border border-nb-gray-900" data-testid="dry-run-rows">
        {pageRows.length === 0 ? (
          <p className="px-3 py-4 text-sm text-nb-gray-400">Nothing matches the current filter.</p>
        ) : (
          <table className="w-full min-w-[560px] text-sm">
            <thead className="sticky top-0 bg-nb-gray-930">
              <tr className="text-left text-[0.7rem] uppercase tracking-wide text-nb-gray-400 border-b border-nb-gray-900">
                <th className="py-1.5 px-3 font-medium">Action</th>
                <th className="py-1.5 px-3 font-medium">Source Item</th>
                <th className="py-1.5 px-3 font-medium">Current Resource</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((a, i) => (
                <tr key={`${a.action}-${a.key}-${i}`} className="border-b border-nb-gray-900 last:border-0 align-top">
                  <td className="py-1.5 px-3 w-32"><SmallBadge variant={DRY_ACTION_META[a.action]?.variant || 'gray'}>{dryActionLabel(a.action)}</SmallBadge></td>
                  <td className="py-1.5 px-3 min-w-0">
                    <span className="text-nb-gray-100">{a.name || a.key || '-'}</span>
                    {a.address && <span className="ml-2 font-mono text-xs text-nb-gray-400">{a.address}</span>}
                    {showDryRunKey(a) && <span className="block text-[0.7rem] text-nb-gray-500">key: {a.key}</span>}
                    {a.description && <span className="block text-xs text-nb-gray-400 truncate max-w-[300px]" title={a.description}>{a.description}</span>}
                    {a.note && <span className="block text-xs text-yellow-500">{a.note}</span>}
                  </td>
                  <td className="py-1.5 px-3">
                    {a.current ? (
                      <>
                        <span className="inline-flex items-center gap-1.5">
                          {a.current.enabled !== undefined && (
                            <span
                              className={cn('h-2 w-2 rounded-full shrink-0', a.current.enabled ? 'bg-green-500' : 'bg-nb-gray-500')}
                              title={a.current.enabled ? 'Enabled' : 'Disabled'}
                            />
                          )}
                          <span className="text-nb-gray-200">{a.current.name || '-'}</span>
                        </span>
                        {a.current.address && a.current.address !== a.address && (
                          <span className="block ml-3.5 font-mono text-xs text-nb-gray-400">{a.current.address}</span>
                        )}
                      </>
                    ) : (
                      <span className="text-xs italic text-nb-gray-500">{a.action === 'create' ? 'none - will be created' : '-'}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-nb-gray-400">
        <p>
          {rows.length} item(s){filter || q ? ` (of ${result.actions.length})` : ''}
        </p>
        {totalPages > 1 && (
          <span className="inline-flex items-center gap-2">
            <button type="button" onClick={() => setPage(Math.max(1, page - 1))} disabled={page <= 1} className="disabled:opacity-40 hover:underline">Prev</button>
            Page {page}/{totalPages}
            <button type="button" onClick={() => setPage(Math.min(totalPages, page + 1))} disabled={page >= totalPages} className="disabled:opacity-40 hover:underline">Next</button>
          </span>
        )}
      </div>
    </div>
  );
}

export function DryRunModal({ automation, result, pending, error, onApproved, onReload, onClose }: {
  automation: Automation;
  result: DryRunResult | undefined;
  pending: boolean;
  error: string;
  onApproved: (r: AutomationRunResult) => void;
  onReload: () => void;
  onClose: () => void;
}) {
  const approve = useApproveAutomation();
  const [problem, setProblem] = useState('');
  const submit = async (planId: string) => {
    setProblem('');
    try {
      onApproved(await approve.mutateAsync({ id: automation.id, planId }));
    } catch (e) {
      setProblem((e as Error).message);
      if (e instanceof ApiError && e.code === 'PLAN_CHANGED') onReload();
    }
  };
  return (
    <Modal open onOpenChange={(open) => { if (!open && !approve.isPending) onClose(); }}>
      <ModalContent maxWidthClass="max-w-4xl" data-testid="dry-run-modal">
        <ModalHeader
          icon={<FlaskConical size={18} />}
          title="Dry Run"
          description={`${automation.name} - nothing was changed; this is the FULL report of what a sync would do right now.`}
          color="netbird"
        />
        <div className="px-8 pb-6 flex flex-col gap-3 min-w-0">
          {problem && <Callout variant="error">{problem}</Callout>}
          {pending ? <Pending>Planning the sync...</Pending> : error ? <Callout variant="error">Dry run failed: {error}</Callout> : result && (
            <>
              <div className="text-sm text-nb-gray-400">
                Source returned <Strong>{result.itemsFound}</Strong> item(s), <Strong>{result.validCount}</Strong> valid · {result.managed} currently managed
              </div>
              <DryRunReport result={result} />
            </>
          )}
        </div>
        <ModalFooter className="items-center">
          <div className="flex gap-3 w-full justify-end">
            {result && !pending && !error && (
              <Button variant="secondary" onClick={() => downloadCsvText(dryRunCsv(result), dryRunFileName(automation.name))} data-testid="dry-run-export">
                <Download size={14} /> Export CSV
              </Button>
            )}
            <Button variant="secondary" onClick={onClose} disabled={approve.isPending}>Close</Button>
            {(result?.overLimit || result?.firstUpdate) && !pending && !error && (
              <Button variant="primary" onClick={() => void submit(result.planId)} disabled={approve.isPending} data-testid="dry-run-apply">
                {approve.isPending ? 'Applying...' : 'Apply Now'}
              </Button>
            )}
          </div>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

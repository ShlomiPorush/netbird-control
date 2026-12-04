import { useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { AlertTriangle, Boxes, PlugZap, RefreshCw, ScrollText, Stethoscope, Wrench } from 'lucide-react';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import CopyToClipboardText from '@nb/components/CopyToClipboardText';
import { Modal, ModalContent, ModalFooter } from '@nb/components/modal/Modal';
import ModalHeader from '@nb/components/modal/ModalHeader';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@nb/components/Tabs';
import { cn } from '@nb/utils/helpers';
import { SmallBadge } from '@/components/access/AccessCells';
import { Pending, RunHistory, TestReport, Tip } from '@/components/operations/AutomationReports';
import { relTime } from '@/lib/automationView';
import { useForgetAutomation, useRepairAutomation } from '@/lib/mutations';
import { useAutomationManaged } from '@/lib/queries';
import type { Automation, AutomationManagedRow, AutomationTestResult } from '@/lib/types';

type DiagTab = 'connection' | 'resources' | 'runs';

const TAB_PANEL = 'mt-0 px-8 py-6 min-w-0';

function ManagedTable({ rows }: { rows: AutomationManagedRow[] }) {
  return (
    <div className="max-h-64 overflow-auto rounded-md border border-nb-gray-900" data-testid="automation-managed">
      <table className="w-full min-w-[480px] text-sm">
        <thead className="sticky top-0 bg-nb-gray-930">
          <tr className="text-left text-xs text-nb-gray-400 border-b border-nb-gray-900">
            <th className="px-3 py-1.5 font-medium">Address</th>
            <th className="px-3 py-1.5 font-medium">Name</th>
            <th className="px-3 py-1.5 font-medium">State</th>
            <th className="px-3 py-1.5 font-medium">Last Seen</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className={cn('border-t border-nb-gray-900 first:border-t-0', r.orphan && 'bg-red-500/5')}>
              <td className="px-3 py-1.5">
                <CopyToClipboardText><span className="font-mono text-nb-gray-200">{r.address}</span></CopyToClipboardText>
              </td>
              <td className="px-3 py-1.5 text-nb-gray-300 truncate max-w-[160px]">{r.name || '-'}</td>
              <td className="px-3 py-1.5">
                {r.orphan ? (
                  <span className="inline-flex items-center gap-1.5 text-red-500"><AlertTriangle size={13} /> Orphan</span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-nb-gray-200">
                    <span className={cn('h-2 w-2 rounded-full', r.status === 'disabled' ? 'bg-nb-gray-500' : 'bg-green-500')} />
                    {r.status === 'disabled' ? 'Disabled' : 'Active'}
                  </span>
                )}
              </td>
              <td className="px-3 py-1.5 text-nb-gray-400" title={r.lastSeenAt || ''}>{relTime(r.lastSeenAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ResourcesTab({ managed, locked, confirming, setConfirming, onRepair, repair, forget, forgetRef }: {
  managed: ReturnType<typeof useAutomationManaged>;
  locked: boolean;
  onRepair: () => void;
  forgetRef: RefObject<HTMLButtonElement | null>;
  confirming: boolean;
  setConfirming: (v: boolean) => void;
  repair: ReturnType<typeof useRepairAutomation>;
  forget: ReturnType<typeof useForgetAutomation>;
}) {
  const rows = managed.data?.resources || [];
  const orphans = rows.filter((r) => r.orphan).length;
  const active = rows.filter((r) => !r.orphan && r.status !== 'disabled').length;
  const disabled = rows.filter((r) => !r.orphan && r.status === 'disabled').length;
  const busy = locked || repair.isPending || forget.isPending;

  return (
    <div className="flex flex-col gap-3 min-w-0">
      <p className="text-sm text-nb-gray-400">Resources this integration created or adopted. They're disabled automatically when they leave the source.</p>
      {managed.isPending ? <Pending>Loading resources...</Pending> : managed.error ? (
        <Callout variant="error">{managed.error.message}</Callout>
      ) : !rows.length ? (
        <div className="flex flex-col items-center gap-1.5 py-8 text-center">
          <Boxes size={22} className="text-nb-gray-500" />
          <div className="text-sm text-nb-gray-400">Nothing managed yet - run a sync to create resources.</div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <SmallBadge variant="green">{active} Active</SmallBadge>
            {!!disabled && <SmallBadge variant="gray">{disabled} Disabled</SmallBadge>}
            {!!orphans && <SmallBadge variant="red">{orphans} Orphan{orphans > 1 ? 's' : ''}</SmallBadge>}
            {managed.data && !managed.data.networkKnown && <span className="text-xs text-yellow-500">Couldn't read the network - orphan status unknown.</span>}
          </div>
          <ManagedTable rows={rows} />
          {orphans > 0 && (
            <Tip>
              <b>{orphans} orphan{orphans > 1 ? 's' : ''}:</b> still tracked here but gone from NetBird (deleted manually). Click <b>Repair</b> to forget them so the next sync re-creates them.
            </Tip>
          )}
        </>
      )}

      {confirming ? (
        <Callout variant="warning" data-testid="forget-confirm">
          <div>
            <div className="font-medium">Forget All Managed State?</div>
            Stop tracking all {rows.length} resource(s)? They stay in NetBird unchanged, but this automation will no longer disable them when they leave the source (matching addresses may be re-adopted on the next sync).
          </div>
        </Callout>
      ) : (!!rows.length || repair.data || forget.data || repair.error || forget.error) && (
        <div className="flex flex-wrap items-center gap-2">
          {!!rows.length && (
            <>
              <Button variant="secondary" size="xs" onClick={onRepair} disabled={busy || !orphans} data-testid="automation-repair">
                <Wrench size={14} /> Repair{orphans ? ` (${orphans})` : ''}
              </Button>
              <Button ref={forgetRef} variant="secondary" size="xs" onClick={() => setConfirming(true)} disabled={busy} data-testid="automation-forget">
                Forget All
              </Button>
            </>
          )}
          {repair.data && <span className="text-xs text-green-500">Removed {repair.data.removed} orphan(s).</span>}
          {forget.data && <span className="text-xs text-green-500">Cleared {forget.data.forgotten}.</span>}
          {(repair.error || forget.error) && <span className="text-xs text-red-500">{(repair.error || forget.error)?.message}</span>}
        </div>
      )}
    </div>
  );
}

export function DiagnosticsModal({ automation, syncing, test, onRetest, onClose }: {
  automation: Automation;
  syncing: boolean;
  test: { pending: boolean; result: AutomationTestResult | undefined; error: string };
  onRetest: () => void;
  onClose: () => void;
}) {
  const repair = useRepairAutomation();
  const forget = useForgetAutomation();
  const [tab, setTab] = useState<DiagTab>('connection');
  const [confirming, setConfirming] = useState(false);
  const forgetRef = useRef<HTMLButtonElement>(null);
  const doneRef = useRef<HTMLButtonElement>(null);
  const managed = useAutomationManaged(automation.id);
  const managedCount = managed.data?.resources.length || 0;
  const locked = syncing || managed.isFetching || !!managed.error;
  const busy = repair.isPending || forget.isPending;
  const report = test.error ? { error: test.error, stage: 'request' } : test.result;

  const switchTab = (next: string) => {
    setConfirming(false);
    setTab(next as DiagTab);
  };
  const leaveConfirm = (target: RefObject<HTMLButtonElement | null>) => {
    flushSync(() => setConfirming(false));
    target.current?.focus();
  };
  const doRepair = () => {
    forget.reset();
    repair.mutate(automation.id);
  };
  const doForget = () => {
    repair.reset();
    forget.mutate(automation.id, {
      onSuccess: () => leaveConfirm(doneRef),
      onError: () => leaveConfirm(forgetRef),
    });
  };

  return (
    <Modal open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <ModalContent maxWidthClass="max-w-3xl" data-testid="automation-diagnostics">
        <ModalHeader
          icon={<Stethoscope size={18} />}
          title={`Diagnostics - ${automation.name}`}
          description="Check the connection, inspect what's managed, and review the run log."
          color="netbird"
        />
        <Tabs value={tab} onValueChange={switchTab}>
          <TabsList justify="start" className="px-8">
            <TabsTrigger value="connection"><PlugZap size={14} /> Connection</TabsTrigger>
            <TabsTrigger value="resources"><Boxes size={14} /> Resources{managedCount ? ` (${managedCount})` : ''}</TabsTrigger>
            <TabsTrigger value="runs"><ScrollText size={14} /> Runs</TabsTrigger>
          </TabsList>
          <TabsContent value="connection" className={TAB_PANEL}>
            {test.pending
              ? <Pending>Checking the source...</Pending>
              : report ? <TestReport result={report} /> : <div className="py-10 text-center text-sm text-nb-gray-400">Click Re-Test to check the connection.</div>}
          </TabsContent>
          <TabsContent value="resources" className={TAB_PANEL}>
            <ResourcesTab
              managed={managed}
              locked={locked}
              confirming={confirming}
              setConfirming={setConfirming}
              onRepair={doRepair}
              repair={repair}
              forget={forget}
              forgetRef={forgetRef}
            />
          </TabsContent>
          <TabsContent value="runs" className={TAB_PANEL}>
            <RunHistory id={automation.id} />
          </TabsContent>
        </Tabs>
        <ModalFooter className="items-center">
          <div className="flex gap-3 w-full justify-end">
            {confirming ? (
              <>
                <Button key="forget-back" variant="secondary" onClick={() => leaveConfirm(forgetRef)} disabled={busy} autoFocus>Back</Button>
                <Button key="forget-submit" variant="danger" onClick={doForget} disabled={busy || locked} data-testid="forget-confirm-submit">
                  {forget.isPending ? 'Forgetting...' : 'Forget'}
                </Button>
              </>
            ) : (
              <>
                {tab === 'connection' && (
                  <Button key="retest" variant="secondary" onClick={onRetest} disabled={test.pending}>
                    <RefreshCw size={14} className={test.pending ? 'animate-spin' : undefined} /> Re-Test
                  </Button>
                )}
                <Button key="done" ref={doneRef} variant="primary" onClick={onClose} disabled={busy}>Done</Button>
              </>
            )}
          </div>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

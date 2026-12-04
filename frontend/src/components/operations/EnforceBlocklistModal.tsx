import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { CheckCircle2, Loader2, ShieldAlert } from 'lucide-react';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import { Checkbox } from '@nb/components/Checkbox';
import { Modal, ModalContent, ModalFooter } from '@nb/components/modal/Modal';
import ModalHeader from '@nb/components/modal/ModalHeader';
import { SmallBadge } from '@/components/access/AccessCells';
import { enforceSelection, groupMatchesByNetwork } from '@/lib/blocklistView';
import { useEnforceBlocklist, useScanBlockedResources } from '@/lib/mutations';
import { useNetworks } from '@/lib/queries';
import type { BlockedMatchesResult, EnforceBlocklistResult } from '@/lib/types';

function EmptyResult({ title, children }: { title: string; children: string }) {
  return (
    <div className="flex flex-col items-center gap-2 py-10 text-center">
      <CheckCircle2 size={22} className="text-green-500" />
      <div className="text-sm font-medium text-nb-gray-100">{title}</div>
      <p className="max-w-md text-sm text-nb-gray-400">{children}</p>
    </div>
  );
}

function ResultView({ result }: { result: EnforceBlocklistResult }) {
  return (
    <div className="flex flex-col gap-3">
      <Callout variant="success" icon={<CheckCircle2 size={16} className="shrink-0 relative top-[1px]" />}>
        <div>
          <div className="font-medium">Done</div>
          {result.deleted} deleted · {result.disabled} disabled
          {result.skipped ? ` · ${result.skipped} already disabled` : ''}
          {result.failed ? <span className="text-red-700 dark:text-red-400"> · {result.failed} failed</span> : ''}
        </div>
      </Callout>
      {!!result.errors?.length && (
        <Callout variant="error">
          <div className="flex flex-col gap-0.5 font-mono text-xs">
            {result.errors.map((e) => <div key={`${e.networkId}:${e.resourceId}`}>{e.resourceId}: {e.error}</div>)}
          </div>
        </Callout>
      )}
    </div>
  );
}

export function EnforceBlocklistModal({ onClose }: { onClose: () => void }) {
  const startScan = useScanBlockedResources().mutate;
  const enforce = useEnforceBlocklist();
  const networks = useNetworks().data;
  const [data, setData] = useState<BlockedMatchesResult | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState<EnforceBlocklistResult | null>(null);
  const [scanError, setScanError] = useState('');
  const [applyError, setApplyError] = useState('');
  const applyRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    startScan(undefined, {
      onSuccess: (r) => {
        setData(r);
        setSelected(new Set(r.matches.map((m) => m.resourceId)));
      },
      onError: (e) => setScanError(e.message),
    });
  }, [startScan]);

  const netName = useMemo(() => {
    const m = new Map((networks || []).map((n) => [n.id, n.name || n.id]));
    return (id: string) => m.get(id) || id;
  }, [networks]);
  const matches = useMemo(() => data?.matches || [], [data]);
  const grouped = useMemo(() => groupMatchesByNetwork(matches), [matches]);
  const pick = enforceSelection(matches, selected);

  const toggle = (id: string) => setSelected((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });

  const backToList = () => {
    flushSync(() => setConfirming(false));
    applyRef.current?.focus();
  };

  const apply = async () => {
    if (!pick.ids.length) return;
    setApplyError('');
    try {
      setResult(await enforce.mutateAsync(pick.ids));
    } catch (e) {
      setApplyError((e as Error).message);
      backToList();
      return;
    }
    setConfirming(false);
  };

  let body: ReactNode;
  if (scanError) body = <Callout variant="error">{scanError}</Callout>;
  else if (!data) {
    body = (
      <div className="flex items-center justify-center gap-2.5 py-12 text-sm text-nb-gray-400">
        <Loader2 size={16} className="animate-spin" /> Scanning existing resources...
      </div>
    );
  } else if (result) body = <ResultView result={result} />;
  else if (!matches.length) {
    body = data.entries === 0
      ? <EmptyResult title="No Enforcing Entries">No blocklist entry is set to Disable or Delete existing. Edit an entry and set Existing Resources first.</EmptyResult>
      : <EmptyResult title="Nothing To Enforce">No existing resources match a blocklist entry set to disable or delete.</EmptyResult>;
  } else if (confirming) {
    body = (
      <Callout variant="warning" data-testid="enforce-confirm">
        <div>
          <div className="font-medium">Enforce Blocklist On Existing Resources?</div>
          {pick.disableCount} resource(s) will be disabled and {pick.deleteCount} permanently deleted from NetBird.
          {pick.deleteCount ? ' Deletion cannot be undone.' : ''}
        </div>
      </Callout>
    );
  } else {
    body = (
      <div className="flex flex-col gap-3 min-w-0">
        {applyError && <Callout variant="error" data-testid="enforce-apply-error">{applyError}</Callout>}
        <Callout variant="warning">
          <span>
            <b>{matches.length}</b> existing resource(s) match a blocked address across <b>{grouped.length}</b> network(s). Review and uncheck any you want to keep.
          </span>
        </Callout>
        <div className="max-h-[46vh] overflow-y-auto rounded-md border border-nb-gray-900" data-testid="enforce-matches">
          {grouped.map(([networkId, rows]) => (
            <div key={networkId}>
              <div className="sticky top-0 bg-nb-gray-930 px-3 py-1.5 text-[0.72rem] uppercase tracking-wide text-nb-gray-400">{netName(networkId)}</div>
              {rows.map((m) => (
                <label key={m.resourceId} className="flex items-center gap-3 border-t border-nb-gray-900 px-3 py-2 min-w-0 cursor-pointer hover:bg-nb-gray-900/40">
                  <Checkbox checked={selected.has(m.resourceId)} onCheckedChange={() => toggle(m.resourceId)} />
                  <span className="font-mono text-xs text-nb-gray-100 min-w-0 truncate">{m.address}</span>
                  <span className="text-xs text-nb-gray-400 min-w-0 truncate flex-1">{m.resourceName}</span>
                  {m.action === 'disable' && !m.enabled && <SmallBadge variant="gray">Already Off</SmallBadge>}
                  <SmallBadge variant={m.action === 'delete' ? 'red' : 'yellow'}>{m.action === 'delete' ? 'Delete' : 'Disable'}</SmallBadge>
                </label>
              ))}
            </div>
          ))}
        </div>
        <div className="text-xs text-nb-gray-400">
          Selected: <b className="text-nb-gray-200">{pick.disableCount}</b> to disable · <b className={pick.deleteCount ? 'text-red-700 dark:text-red-400' : 'text-nb-gray-200'}>{pick.deleteCount}</b> to delete.
        </div>
      </div>
    );
  }

  const canApply = !scanError && !result && matches.length > 0;

  return (
    <Modal open onOpenChange={(open) => { if (!open && !enforce.isPending) onClose(); }}>
      <ModalContent maxWidthClass="max-w-3xl" data-testid="enforce-blocklist-modal">
        <ModalHeader
          icon={<ShieldAlert size={18} />}
          title="Enforce Blocklist On Existing Resources"
          description="Find resources that already match a blocked address and disable or delete them."
          color="red"
        />
        <div className="px-8 pb-6 min-w-0">{body}</div>
        <ModalFooter className="items-center">
          <div className="flex gap-3 w-full justify-end">
            {confirming ? (
              <>
                <Button key="back" variant="secondary" onClick={backToList} disabled={enforce.isPending} autoFocus>Back</Button>
                <Button key="confirm-submit" variant="danger" onClick={() => void apply()} disabled={enforce.isPending} data-testid="enforce-confirm-submit">
                  {enforce.isPending ? 'Applying...' : pick.deleteCount ? 'Disable & Delete' : 'Disable'}
                </Button>
              </>
            ) : (
              <>
                <Button key="cancel" variant="secondary" onClick={onClose}>{result ? 'Close' : 'Cancel'}</Button>
                {canApply && (
                  <Button key="apply" ref={applyRef} variant="danger" onClick={() => setConfirming(true)} disabled={!pick.ids.length} data-testid="enforce-apply">
                    Apply To {pick.ids.length}
                  </Button>
                )}
              </>
            )}
          </div>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

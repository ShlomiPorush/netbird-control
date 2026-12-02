import { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Loader2, Wand2 } from 'lucide-react';
import Badge from '@nb/components/Badge';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import { Checkbox } from '@nb/components/Checkbox';
import { Modal, ModalClose, ModalContent, ModalFooter } from '@nb/components/modal/Modal';
import ModalHeader from '@nb/components/modal/ModalHeader';
import { useApplyTidyNames, useTidyNamesPlan } from '@/lib/mutations';
import type { TidyNamesPlan, TidyNamesResult } from '@/lib/types';

export function TidyNamesModal({ onClose }: { onClose: () => void }) {
  const plan = useTidyNamesPlan();
  const apply = useApplyTidyNames();
  const [data, setData] = useState<TidyNamesPlan | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [result, setResult] = useState<TidyNamesResult | null>(null);
  const [error, setError] = useState('');
  const loadPlan = plan.mutateAsync;

  useEffect(() => {
    loadPlan()
      .then((r) => {
        setData(r);
        setSelected(new Set(r.items.filter((x) => x.changed).map((x) => x.id)));
      })
      .catch((e) => setError((e as Error).message));
  }, [loadPlan]);

  const items = data?.items || [];
  const changed = items.filter((x) => x.changed);
  const alreadyOk = items.length - changed.length;
  const allOn = changed.length > 0 && changed.every((x) => selected.has(x.id));
  const toggle = (id: string, on: boolean) =>
    setSelected((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const run = async () => {
    setError('');
    try {
      setResult(await apply.mutateAsync([...selected]));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <Modal open onOpenChange={(open) => { if (!open) onClose(); }}>
      <ModalContent maxWidthClass="max-w-2xl">
        <ModalHeader
          icon={<Wand2 size={18} />}
          title="Tidy Policy Names"
          description={data
            ? `Template: ${data.template} · Shared resources: ${data.sharedTemplate || '{service}'} (change under Settings → General)`
            : 'Align resource-policy names with the naming template.'}
          color="netbird"
        />
        <div className="px-8 pb-6 min-w-0" data-testid="tidy-names-body">
          {!data && !error ? (
            <div className="flex items-center justify-center gap-2.5 py-12 text-nb-gray-400 text-sm">
              <Loader2 size={16} className="animate-spin" /> Scanning policies...
            </div>
          ) : error ? (
            <Callout variant="error">{error}</Callout>
          ) : result ? (
            <div className="flex flex-col gap-3" data-testid="tidy-names-result">
              <Callout variant="success" icon={<CheckCircle2 size={16} className="shrink-0 mt-0.5" />}>
                <span className="font-medium">Done</span> - {result.renamed} renamed
                {result.failed ? <span className="text-red-500"> · {result.failed} failed</span> : null}
              </Callout>
              {!!result.errors?.length && (
                <Callout variant="error">
                  {result.errors.map((e) => (
                    <div key={e.id}>{e.name || e.id}: {e.error}</div>
                  ))}
                </Callout>
              )}
            </div>
          ) : !changed.length ? (
            <div className="flex flex-col items-center text-center gap-2 py-10">
              <CheckCircle2 size={24} className="text-green-500" />
              <div className="text-sm font-medium text-nb-gray-100">Everything Already Matches</div>
              <div className="text-sm text-nb-gray-400">
                All {items.length} eligible resource policies already follow the template.
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3 min-w-0">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 sm:gap-3">
                <div className="text-sm text-nb-gray-400">
                  <b className="text-nb-gray-200">{changed.length}</b> of {items.length} eligible policies would be renamed.
                  {alreadyOk > 0 && <> {alreadyOk} already match.</>}
                  {(data?.excluded || 0) > 0 && <> {data!.excluded} excluded (Access Profile / temporary / group-based policies).</>}
                  {(data?.excludedCollisions || 0) > 0 && (
                    <> <span className="text-yellow-500">{data!.excludedCollisions} excluded - they would get identical names on one resource (their current names distinguish the services).</span></>
                  )}
                </div>
                <button
                  type="button"
                  className="text-sm text-netbird hover:underline shrink-0 self-start"
                  onClick={() => setSelected(allOn ? new Set() : new Set(changed.map((x) => x.id)))}
                  data-testid="tidy-names-toggle-all"
                >
                  {allOn ? 'Clear Selection' : `Select All (${changed.length})`}
                </button>
              </div>
              <div className="rounded-md border border-nb-gray-900 divide-y divide-nb-gray-900 max-h-[48vh] overflow-y-auto min-w-0">
                {changed.map((it) => (
                  <label
                    key={it.id}
                    className="flex items-center gap-3 px-3 py-2.5 cursor-pointer hover:bg-nb-gray-920/50 min-w-0"
                    data-testid="tidy-names-item"
                  >
                    <Checkbox
                      checked={selected.has(it.id)}
                      onCheckedChange={(v) => toggle(it.id, !!v)}
                      aria-label={`Rename ${it.currentName || 'this policy'}`}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                        <span className="text-sm text-nb-gray-400 line-through break-all">{it.currentName || '(unnamed)'}</span>
                        <ArrowRight size={13} className="text-nb-gray-400 shrink-0" />
                        <span className="text-sm font-medium text-nb-gray-100 break-all">{it.proposedName}</span>
                      </span>
                      <span className="block text-xs text-nb-gray-400 truncate">{it.resourceName}</span>
                    </span>
                    {it.shared && <Badge variant="blueDark" className="shrink-0">Shared</Badge>}
                    <Badge variant="gray" className="shrink-0 uppercase">{it.protocol}</Badge>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
        <ModalFooter className="items-center">
          <div className="flex gap-3 w-full justify-end">
            <ModalClose asChild>
              <Button variant="secondary" data-testid="tidy-names-close">{result ? 'Close' : 'Cancel'}</Button>
            </ModalClose>
            {!result && changed.length > 0 && (
              <Button
                variant="primary"
                onClick={() => void run()}
                disabled={!selected.size || apply.isPending}
                data-testid="tidy-names-apply"
              >
                {apply.isPending ? 'Renaming...' : `Rename ${selected.size}`}
              </Button>
            )}
          </div>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

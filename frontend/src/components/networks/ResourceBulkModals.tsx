import { useState, type ReactNode } from 'react';
import { AlertTriangle, ArrowRight, Combine, Share2 } from 'lucide-react';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import HelpText from '@nb/components/HelpText';
import { Label } from '@nb/components/Label';
import { Modal, ModalContent, ModalFooter } from '@nb/components/modal/Modal';
import { useReturnFocusToOpener } from '@/lib/useReturnFocusToOpener';
import ModalHeader from '@nb/components/modal/ModalHeader';
import { SelectDropdown } from '@nb/components/select/SelectDropdown';
import { useConfirm } from '@/contexts/ConfirmContext';
import { useMergeResources, useMoveResources } from '@/lib/mutations';
import { useNetworks } from '@/lib/queries';
import type { Resource } from '@/lib/types';

function BulkModal({ icon, title, description, onClose, footer, children, testId }: {
  icon: ReactNode;
  title: string;
  description: string;
  onClose: () => void;
  footer: ReactNode;
  children: ReactNode;
  testId: string;
}) {
  const returnFocus = useReturnFocusToOpener();
  return (
    <Modal open onOpenChange={(open) => { if (!open) onClose(); }}>
      <ModalContent maxWidthClass="max-w-xl" onPointerDownOutside={(e) => e.preventDefault()} onCloseAutoFocus={returnFocus} data-testid={testId}>
        <ModalHeader icon={icon} color="netbird" title={title} description={description} />
        <div className="px-8 pb-6 flex flex-col gap-4 min-w-0">{children}</div>
        <ModalFooter className="items-center">
          <div className="flex gap-3 w-full justify-end">{footer}</div>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

export function MoveResourcesModal({ networkId, resources, onDone, onClose }: {
  networkId: string;
  resources: Resource[];
  onDone: () => void;
  onClose: () => void;
}) {
  const move = useMoveResources(networkId);
  const confirm = useConfirm();
  const networks = (useNetworks().data || []).filter((n) => n.id !== networkId);
  const [target, setTarget] = useState('');
  const [error, setError] = useState('');

  const submit = async () => {
    setError('');
    if (!target) { setError('Pick the network to move the resources to.'); return; }
    try {
      const out = await move.mutateAsync({ ids: resources.map((r) => r.id), targetNetworkId: target });
      onDone();
      onClose();
      await confirm({
        title: out.failed.length ? 'Move Finished With Issues' : 'Resources Moved',
        message: [
          out.moved.length ? `Moved to ${out.targetNetworkName}: ${out.moved.join(', ')}.` : '',
          out.failed.length ? `Not moved: ${out.failed.map((f) => `${f.name} - ${f.error}`).join(' · ')}` : '',
        ].filter(Boolean).join('\n'),
        confirmText: 'OK',
      });
    } catch (e) { setError((e as Error).message); }
  };

  return (
    <BulkModal
      icon={<ArrowRight size={18} />}
      title="Move To Another Network"
      description="Each resource is recreated in the target network with its groups and settings, every access policy follows it, and the original is removed. Nothing changes about who has access."
      onClose={onClose}
      testId="move-resources-modal"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={submit} disabled={!target || move.isPending}>
            <ArrowRight size={15} /> {move.isPending ? 'Moving…' : `Move ${resources.length} Resource${resources.length === 1 ? '' : 's'}`}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-1.5">
        <Label as="div">Moving</Label>
        <div className="flex flex-wrap gap-1.5">
          {resources.map((r) => (
            <span key={r.id} className="inline-flex items-center gap-1.5 rounded-md border border-nb-gray-800 bg-nb-gray-920 px-2 py-0.5 text-[0.78rem] text-nb-gray-200">
              <Share2 size={11} className="text-nb-gray-400" /> {r.name || r.id}
              <span className="text-nb-gray-400">· {r.address}</span>
            </span>
          ))}
        </div>
      </div>
      <div className="flex flex-col">
        <Label as="div">Target Network</Label>
        <HelpText>The resources will be routed by this network's routing peers from now on - make sure they can reach the addresses.</HelpText>
        <SelectDropdown value={target} onChange={setTarget} placeholder="Select a network…" showSearch
          options={networks.map((n) => ({ value: n.id, label: n.name || n.id }))} />
      </div>
      <HelpText margin={false}>Resources attached to an active temporary grant are skipped (end or revoke the grant first). A resource whose address already exists in the target network is skipped too.</HelpText>
      {error && <Callout variant="error">{error}</Callout>}
    </BulkModal>
  );
}

export interface MergeRow { id: string; name: string; address: string; networkId?: string; networkName?: string }
export function MergeResourcesModal({ networkId, resources, onDone, onClose }: {
  networkId: string;
  resources: MergeRow[];
  onDone: () => void;
  onClose: () => void;
}) {
  const merge = useMergeResources(networkId);
  const confirm = useConfirm();
  const [keepId, setKeepId] = useState(resources[0]?.id || '');
  const [error, setError] = useState('');
  const addr = (r: MergeRow) => (r.address || '').trim().toLowerCase();
  const sameAddress = resources.length >= 2 && resources.every((r) => addr(r) === addr(resources[0]));
  const crossNetwork = new Set(resources.map((r) => r.networkId || networkId)).size > 1;
  const keptRow = resources.find((r) => r.id === keepId);

  const submit = async () => {
    setError('');
    try {
      const out = await merge.mutateAsync({ ids: resources.map((r) => r.id), keepId });
      onDone();
      onClose();
      await confirm({
        title: 'Resources Merged',
        message: `Kept "${out.keptName}". ${out.movedPolicies} polic${out.movedPolicies === 1 ? 'y' : 'ies'} moved to it; deleted: ${out.deleted.join(', ')}.`,
        confirmText: 'OK',
      });
    } catch (e) { setError((e as Error).message); }
  };

  return (
    <BulkModal
      icon={<Combine size={18} />}
      title="Merge Into One Resource"
      description="Several resources sharing one address make NetBird apply their policies unpredictably - merging keeps one resource with ALL the policies."
      onClose={onClose}
      testId="merge-resources-modal"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={submit} disabled={!sameAddress || !keepId || merge.isPending}>
            <Combine size={15} /> {merge.isPending ? 'Merging…' : `Merge ${resources.length} Resources`}
          </Button>
        </>
      }
    >
      {!sameAddress && (
        <Callout variant="error">The selected resources do not share the same address - only exact duplicates can be merged.</Callout>
      )}
      <div className="flex flex-col">
        <Label as="div">Keep This Resource</Label>
        <HelpText>Every access policy of the others is re-pointed at it, group memberships are combined, and the rest are deleted.</HelpText>
        <div className="mt-1 rounded-md border border-nb-gray-800 divide-y divide-nb-gray-900">
          {resources.map((r) => (
            <label key={r.id} className="flex items-center gap-3 px-3 py-2.5 cursor-pointer hover:bg-nb-gray-920">
              <input type="radio" name="keep" className="accent-netbird" checked={keepId === r.id} onChange={() => setKeepId(r.id)} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-nb-gray-100">{r.name || r.id}</span>
                <span className="block truncate text-[0.76rem] text-nb-gray-400">{r.address}{r.networkName ? ` · ${r.networkName}` : ''}</span>
              </span>
              {keepId === r.id
                ? <span className="text-[0.68rem] uppercase tracking-wide text-green-500 shrink-0">Kept</span>
                : <span className="text-[0.68rem] uppercase tracking-wide text-red-400 shrink-0">Deleted</span>}
            </label>
          ))}
        </div>
      </div>
      {crossNetwork && (
        <Callout variant="warning" icon={<AlertTriangle size={14} className="shrink-0 relative top-[3px]" />}>
          These resources live in <b>different networks</b>. After the merge, ALL traffic to this address flows through
          the routing peers of {keptRow?.networkName ? <b>{keptRow.networkName}</b> : "the surviving resource's network"} -
          make sure they can reach the address and handle the load.
        </Callout>
      )}
      {error && <Callout variant="error">{error}</Callout>}
    </BulkModal>
  );
}

import { Callout } from '@nb/components/Callout';
import { Modal, ModalContent } from '@nb/components/modal/Modal';
import ModalHeader from '@nb/components/modal/ModalHeader';
import NetworkResourceModal from '@nb/modules/networks/resources/NetworkResourceModal';
import { ChevronRight, Loader2, WorkflowIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { NbScope } from '@/components/layout/NbScope';
import { useNetworkDetail } from '@/lib/queries';

type Props = {
  networks: { id: string; name: string }[];
  address: string;
  onCreated: (resourceId: string) => void;
  onUncertain: () => void;
  onClose: () => void;
};

export function AddResourceModal(props: Props) {
  return (
    <NbScope>
      <AddResourceFlow {...props} />
    </NbScope>
  );
}

function AddResourceFlow({ networks, address, onCreated, onUncertain, onClose }: Props) {
  const [chosen, setChosen] = useState<string | null>(networks.length === 1 ? networks[0].id : null);
  if (!chosen) {
    return (
      <StepModal onClose={onClose} description={`Choose the network ${address} is added to.`}>
        <ul className="flex flex-col gap-2 px-8 pb-2">
          {networks.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                onClick={() => setChosen(n.id)}
                title={n.name || n.id}
                className="flex w-full items-center justify-between gap-3 rounded-md border border-nb-gray-900 px-4 py-3 text-left text-sm font-medium text-nb-gray-100 transition-colors hover:border-netbird hover:bg-nb-gray-900/40 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-netbird"
              >
                <span className="truncate">{n.name || n.id}</span>
                <ChevronRight size={16} className="shrink-0 text-nb-gray-400" />
              </button>
            </li>
          ))}
        </ul>
      </StepModal>
    );
  }
  return <AddToNetwork networkId={chosen} address={address} onCreated={onCreated} onUncertain={onUncertain} onClose={onClose} />;
}

function StepModal({ onClose, description, children }: { onClose: () => void; description: string; children: ReactNode }) {
  return (
    <Modal open onOpenChange={(next) => !next && onClose()}>
      <ModalContent maxWidthClass="max-w-[680px]">
        <ModalHeader icon={<WorkflowIcon size={20} />} title="Add Resource" description={description} color="yellow" />
        {children}
      </ModalContent>
    </Modal>
  );
}

function AddToNetwork({ networkId, address, onCreated, onUncertain, onClose }: Omit<Props, 'networks'> & { networkId: string }) {
  const detail = useNetworkDetail(networkId);
  if (!detail.data || !detail.data.resourcesListed) {
    return (
      <StepModal onClose={onClose} description="Add a resource to this network and control which peers can access it.">
        <div className="px-8 pb-2">
          {detail.data || detail.isError ? (
            <Callout variant="error">
              {detail.data
                ? "The resources of this network couldn't be loaded. Close this and try again."
                : "The network couldn't be loaded. Close this and try again."}
            </Callout>
          ) : (
            <div className="flex justify-center py-8">
              <Loader2 size={22} className="animate-spin text-nb-gray-400" />
            </div>
          )}
        </div>
      </StepModal>
    );
  }
  const resources = detail.data.resources || [];
  return (
    <NetworkResourceModal
      open
      networkId={networkId}
      resource={null}
      otherResources={resources.map((r) => ({ name: r.name || '', address: r.address || '' }))}
      allowDuplicates={detail.data.allowDuplicates}
      initialAddress={address}
      policiesLoaded={detail.data.policiesListed}
      onReload={() => detail.refetch().then((result) => result.data)}
      onCreated={onCreated}
      onUncertain={onUncertain}
      onClose={onClose}
    />
  );
}

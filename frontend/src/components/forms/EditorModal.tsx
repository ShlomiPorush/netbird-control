import { useMemo, useState, type ReactNode, type SetStateAction } from 'react';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import { Modal, ModalClose, ModalContent, ModalFooter } from '@nb/components/modal/Modal';
import ModalHeader from '@nb/components/modal/ModalHeader';
import type { Group } from '@nb/interfaces/Group';

export type NamedRef = { id: string; name: string };

export function useIdSelection(options: NamedRef[], ids: string[], setIds: (next: string[]) => void) {
  const byId = useMemo(() => new Map(options.map((o) => [o.id, o.name])), [options]);
  const groups = useMemo<Group[]>(() => options.map((o) => ({ id: o.id, name: o.name })), [options]);
  const values = useMemo<Group[]>(() => ids.map((id) => ({ id, name: byId.get(id) || id })), [ids, byId]);
  const onChange = (next: SetStateAction<Group[]>) => {
    const list = typeof next === 'function' ? next(values) : next;
    setIds(list.map((g) => g.id).filter((id): id is string => !!id));
  };
  return { groups, values, onChange };
}

export function EditorModal({ icon, title, description, busy, error, submitLabel, submitDisabled, onSubmit, onClose, testId, children }: {
  icon: ReactNode;
  title: string;
  description: string;
  busy: boolean;
  error: string;
  submitLabel: string;
  submitDisabled: boolean;
  onSubmit: () => void;
  onClose: () => void;
  testId: string;
  children: ReactNode;
}) {
  return (
    <Modal open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <ModalContent maxWidthClass="max-w-2xl" data-testid={testId}>
        <ModalHeader icon={icon} title={title} description={description} color="netbird" />
        <div className="px-8 pb-6 flex flex-col gap-6 min-w-0">
          {children}
          {error && <Callout variant="error">{error}</Callout>}
        </div>
        <ModalFooter className="items-center">
          <div className="flex gap-3 w-full justify-end">
            <ModalClose asChild>
              <Button variant="secondary" disabled={busy}>Cancel</Button>
            </ModalClose>
            <Button variant="primary" onClick={onSubmit} disabled={busy || submitDisabled} data-testid={`${testId}-submit`}>
              {busy ? 'Saving...' : submitLabel}
            </Button>
          </div>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

export function useSubmit(onSubmit: () => Promise<void>) {
  const [error, setError] = useState('');
  const run = () => {
    setError('');
    onSubmit().catch((e) => setError((e as Error).message || 'Failed to save'));
  };
  return { error, run };
}

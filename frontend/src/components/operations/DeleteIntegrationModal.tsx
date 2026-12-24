import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import Button from '@nb/components/Button';
import { Modal, ModalContent, ModalFooter } from '@nb/components/modal/Modal';
import ModalHeader from '@nb/components/modal/ModalHeader';
import { deleteChoices } from '@/lib/automationView';
import { useDeletableResources } from '@/lib/queries';
import type { Automation, DeleteChoice } from '@/lib/types';

export function DeleteIntegrationModal({ automation, onDelete, onClose }: {
  automation: Automation;
  onDelete: (choice: DeleteChoice) => void;
  onClose: () => void;
}) {
  const [choice, setChoice] = useState<DeleteChoice | null>(null);
  const deletable = useDeletableResources(automation.kind === 'addresses' ? automation.id : undefined);
  return (
    <Modal open onOpenChange={(open) => { if (!open) onClose(); }}>
      <ModalContent maxWidthClass="max-w-md" onPointerDownOutside={(e) => e.preventDefault()} data-testid="delete-integration">
        <ModalHeader
          icon={<Trash2 size={18} />}
          color="netbird"
          title="Delete Integration"
          description={`What should happen to what “${automation.name}” manages in NetBird?`}
        />
        <div role="radiogroup" aria-label="What to do in NetBird" className="flex flex-col gap-3 px-8 pb-6">
          {deleteChoices(automation.kind, deletable.data?.resources).map((c) => (
            <label key={c.value} className="flex items-start gap-2.5 text-sm text-nb-gray-200 cursor-pointer min-w-0 has-[:disabled]:opacity-50 has-[:disabled]:cursor-default">
              <input
                type="radio"
                name="delete-integration"
                className="mt-1 shrink-0 accent-netbird"
                checked={choice === c.value}
                disabled={!c.ready}
                onChange={() => setChoice(c.value)}
              />
              <span className="min-w-0 break-words">{c.text}</span>
            </label>
          ))}
          {deletable.error && <p className="text-xs text-red-500 break-words">{deletable.error.message}</p>}
        </div>
        <ModalFooter className="items-center">
          <div className="flex w-full justify-end gap-3">
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button variant="danger" disabled={!choice} onClick={() => choice && onDelete(choice)}>Delete</Button>
          </div>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

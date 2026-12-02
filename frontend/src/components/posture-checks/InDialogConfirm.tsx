import type { RefObject } from 'react';
import { AlertTriangle } from 'lucide-react';
import Button from '@nb/components/Button';
import { Modal, ModalContent, ModalFooter } from '@nb/components/modal/Modal';
import ModalHeader from '@nb/components/modal/ModalHeader';

type Props = {
  open: boolean;
  title: string;
  description: string;
  confirmText: string;
  onConfirm: () => void;
  onCancel: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
};

export function InDialogConfirm({ open, title, description, confirmText, onConfirm, onCancel, returnFocusRef }: Props) {
  return (
    <Modal open={open} onOpenChange={(next) => { if (!next) onCancel(); }}>
      <ModalContent
        maxWidthClass="max-w-[400px]"
        showClose={false}
        data-testid="in-dialog-confirm"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          returnFocusRef?.current?.focus();
        }}
      >
        <ModalHeader
          title={title}
          description={description}
          icon={<AlertTriangle size={18} />}
          color="red"
          margin="mt-1"
          className="px-8"
        />
        <ModalFooter className="items-center gap-2 pt-5" separator={false}>
          <Button variant="secondary" className="w-full" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="danger" className="w-full" size="sm" onClick={onConfirm} data-testid="in-dialog-confirm-ok">
            {confirmText}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

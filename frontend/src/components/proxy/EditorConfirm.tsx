import { useCallback, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import Button from '@nb/components/Button';
import { Modal, ModalContent, ModalFooter } from '@nb/components/modal/Modal';
import ModalHeader from '@nb/components/modal/ModalHeader';
import type { ConfirmText } from '@/lib/proxyEditor';

export interface EditorConfirmOptions {
  danger?: boolean;
  notice?: boolean;
}

interface PendingConfirm extends ConfirmText, EditorConfirmOptions { confirmText: string }

export function useEditorConfirm() {
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);

  const ask = useCallback((text: ConfirmText, confirmText: string, options: EditorConfirmOptions = {}) =>
    new Promise<boolean>((resolve) => {
      resolver.current = resolve;
      setPending({ ...text, ...options, confirmText });
    }), []);

  const settle = (ok: boolean) => {
    resolver.current?.(ok);
    resolver.current = null;
    setPending(null);
  };

  const dialog = (
    <Modal open={!!pending} onOpenChange={(next) => { if (!next) settle(false); }}>
      {pending && (
        <ModalContent maxWidthClass="max-w-lg" showClose={false} data-testid="editor-confirm">
          <ModalHeader
            icon={<AlertTriangle size={18} />}
            color={pending.danger ? 'red' : 'yellow'}
            title={pending.title}
            description={pending.message}
          />
          <ModalFooter className="items-center">
            <div className="flex gap-3 w-full justify-end">
              {!pending.notice && (
                <Button variant="secondary" onClick={() => settle(false)} data-testid="editor-confirm-cancel">Cancel</Button>
              )}
              <Button variant={pending.danger ? 'danger' : 'primary'} onClick={() => settle(true)} data-testid="editor-confirm-ok">
                {pending.confirmText}
              </Button>
            </div>
          </ModalFooter>
        </ModalContent>
      )}
    </Modal>
  );

  return { ask, dialog };
}

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Trash2 } from 'lucide-react';
import Button from '@nb/components/Button';
import { Modal, ModalContent, ModalFooter } from '@nb/components/modal/Modal';
import ModalHeader from '@nb/components/modal/ModalHeader';
import { NbPortalContainerContext } from '@/components/layout/nbPortal';
import { withoutSettled, withQueued, type QueuedConfirm } from '@/lib/confirmQueue';

interface ConfirmOptions {
  title?: string;
  message: ReactNode;
  confirmText?: string;
  danger?: boolean;
  icon?: ReactNode;
}

type ConfirmFn = (opts: ConfirmOptions) => Promise<boolean>;

const Ctx = createContext<ConfirmFn | null>(null);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [queue, setQueue] = useState<QueuedConfirm<ConfirmOptions>[]>([]);
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const nextId = useRef(0);
  const queueRef = useRef(queue);
  const opener = useRef<Element | null>(null);
  const shown = queue[0];

  useEffect(() => { queueRef.current = queue; }, [queue]);

  const confirm = useCallback<ConfirmFn>((options) => new Promise<boolean>((resolve) => {
    if (!queueRef.current.length) opener.current = document.activeElement;
    nextId.current += 1;
    const id = nextId.current;
    setQueue((current) => withQueued(current, { id, options, resolve }));
  }), []);

  const settle = useCallback((request: QueuedConfirm<ConfirmOptions>, ok: boolean) => {
    request.resolve(ok);
    setQueue((current) => withoutSettled(current, request.id));
  }, []);

  const returnFocus = useCallback((event: Event) => {
    event.preventDefault();
    if (queueRef.current.length) return;
    const el = opener.current;
    if (el instanceof HTMLElement && el !== document.body && el.isConnected) el.focus();
  }, []);

  useEffect(() => {
    if (!shown) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
      if (e.key === 'Enter' && !typing && !e.defaultPrevented) { e.preventDefault(); settle(shown, true); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [shown, settle]);

  return (
    <Ctx.Provider value={confirm}>
      {children}
      <NbPortalContainerContext.Provider value={host}>
        {host && (
          <Modal open={!!shown} onOpenChange={(open) => { if (!open && shown) settle(shown, false); }}>
            {shown && (
              <ModalContent
                key={shown.id}
                maxWidthClass="max-w-md"
                onPointerDownOutside={(e) => e.preventDefault()}
                onCloseAutoFocus={returnFocus}
                data-testid="confirm-dialog"
              >
                <ModalHeader
                  icon={shown.options.icon ?? <Trash2 size={18} />}
                  color="netbird"
                  title={shown.options.title || 'Are You Sure?'}
                  description={shown.options.message}
                />
                <ModalFooter className="items-center">
                  <div className="flex w-full justify-end gap-3">
                    <Button variant="secondary" onClick={() => settle(shown, false)}>Cancel</Button>
                    <Button variant={shown.options.danger === false ? 'primary' : 'danger'} onClick={() => settle(shown, true)}>
                      {shown.options.confirmText || 'Delete'}
                    </Button>
                  </div>
                </ModalFooter>
              </ModalContent>
            )}
          </Modal>
        )}
      </NbPortalContainerContext.Provider>
      {shown && createPortal(<div className="nb-shell relative z-1000" ref={setHost} />, document.body)}
    </Ctx.Provider>
  );
}

export function useConfirm(): ConfirmFn {
  const v = useContext(Ctx);
  if (!v) throw new Error('useConfirm must be used within ConfirmProvider');
  return v;
}

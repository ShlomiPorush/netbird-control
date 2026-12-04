import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import Button from '@nb/components/Button';
import { Modal, ModalContent, ModalFooter } from '@nb/components/modal/Modal';
import ModalHeader from '@nb/components/modal/ModalHeader';
import { useReturnFocusToOpener } from '@/lib/useReturnFocusToOpener';

export function RawModal({ data, onClose, title = 'Raw Webhook Data' }: { data: unknown; onClose: () => void; title?: string }) {
  return (
    <Modal open={!!data} onOpenChange={(open) => { if (!open) onClose(); }}>
      {!!data && <RawModalContent data={data} title={title} />}
    </Modal>
  );
}

function RawModalContent({ data, title }: { data: unknown; title: string }) {
  const [copied, setCopied] = useState(false);
  const returnFocus = useReturnFocusToOpener();
  const display = data && typeof data === 'object' && 'raw_json' in (data as Record<string, unknown>)
    ? (data as Record<string, unknown>).raw_json
    : data;
  const json = JSON.stringify(display, null, 2);

  const copy = () => {
    navigator.clipboard.writeText(json).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); });
  };

  return (
    <ModalContent onPointerDownOutside={(e) => e.preventDefault()} onCloseAutoFocus={returnFocus} data-testid="raw-modal">
      <ModalHeader title={title} description="" className="pb-4 px-8 pr-12" />
      <div className="px-8 pb-6 min-w-0">
        <pre className="text-[0.8rem] leading-relaxed font-mono text-nb-blue-700 dark:text-nb-blue-300 bg-nb-gray-920 dark:bg-black/40 rounded-lg p-4 overflow-auto max-h-[60vh] whitespace-pre-wrap wrap-break-word">
          {json}
        </pre>
      </div>
      <ModalFooter className="items-center">
        <div className="flex w-full justify-end">
          <Button variant="secondary" size="sm" onClick={copy}>
            {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied!' : 'Copy JSON'}
          </Button>
        </div>
      </ModalFooter>
    </ModalContent>
  );
}

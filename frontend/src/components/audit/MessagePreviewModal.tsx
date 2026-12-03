import { AlertCircle, Eye, Loader2, Mail, Send } from 'lucide-react';
import { Modal, ModalContent } from '@nb/components/modal/Modal';
import ModalHeader from '@nb/components/modal/ModalHeader';
import Paragraph from '@nb/components/Paragraph';
import { useOutboundBody } from '@/lib/queries';
import { ChannelBadge } from '@/components/audit/OutboundBadges';

function PreviewNote({ title, text, error = false }: { title: string; text?: string; error?: boolean }) {
  return (
    <div className="flex flex-col items-center text-center gap-1.5 py-10" data-testid={error ? 'preview-error' : 'preview-empty'}>
      {error && <AlertCircle size={18} className="text-red-500" />}
      <div className={error ? 'text-sm text-red-500' : 'text-sm font-medium text-nb-gray-200'}>{title}</div>
      {text && <Paragraph className="text-xs">{text}</Paragraph>}
    </div>
  );
}

export function MessagePreviewModal({ id, onClose }: { id: number | null; onClose: () => void }) {
  const { data, isLoading, isError } = useOutboundBody(id);
  const open = id != null;
  const body = data?.body || '';
  const isEmail = data?.channel === 'email';
  const srcDoc = isEmail
    ? body
    : `<div style="font-family:sans-serif;padding:12px;white-space:pre-wrap">${body}</div>`;
  const icon = data ? (isEmail ? <Mail size={18} /> : <Send size={18} />) : <Eye size={18} />;

  let content;
  if (isLoading) {
    content = <div className="flex justify-center py-10"><Loader2 size={20} className="animate-spin text-nb-gray-400" /></div>;
  } else if (isError) {
    content = <PreviewNote title="Could not load the message." error={true} />;
  } else if (!body) {
    content = <PreviewNote title="No Preview Available" text="This message was sent before message previews were captured." />;
  } else {
    content = (
      <div>
        <div className="mb-2">{data && <ChannelBadge channel={data.channel} />}</div>
        <iframe
          sandbox=""
          srcDoc={srcDoc}
          title="Message Preview"
          className="w-full min-h-[360px] rounded-lg border border-nb-gray-200 dark:border-nb-gray-800 bg-white"
        />
        {isEmail && (
          <p className="mt-2 text-[0.78rem] text-nb-gray-400">Rendered email - external images and scripts are blocked.</p>
        )}
      </div>
    );
  }

  return (
    <Modal open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <ModalContent maxWidthClass="max-w-[820px]" data-testid="message-preview">
        <ModalHeader
          icon={icon}
          title={data ? data.subject || 'Message Preview' : 'Message Preview'}
          description={data ? `To: ${data.recipient || '-'}` : ''}
          truncate={true}
        />
        <div className="px-8 pb-8">{content}</div>
      </ModalContent>
    </Modal>
  );
}

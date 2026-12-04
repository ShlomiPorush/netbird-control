import { useMemo, useState } from 'react';
import { FileClock, Loader2 } from 'lucide-react';
import Button from '@nb/components/Button';
import { Modal, ModalClose, ModalContent, ModalFooter } from '@nb/components/modal/Modal';
import ModalHeader from '@nb/components/modal/ModalHeader';
import { ReviewDecision, ReviewItemText, ReviewKindBadge } from '@/components/access/ReviewCells';
import { sortReviewItems } from '@/lib/accessReview';
import { formatMaybeDate } from '@/lib/logfmt';
import { useRecertRound } from '@/lib/queries';

export function RoundReportModal({ id, onClose }: { id: number; onClose: () => void }) {
  const { data, isLoading, error } = useRecertRound(id);
  const [opener] = useState(() => document.activeElement);
  const items = useMemo(() => sortReviewItems(data?.items || []), [data]);
  const description = data
    ? `Opened ${formatMaybeDate(data.startedAt)}${data.completedAt ? ` · completed ${formatMaybeDate(data.completedAt)}` : ''}`
    : '';

  return (
    <Modal open onOpenChange={(open) => { if (!open) onClose(); }}>
      <ModalContent
        maxWidthClass="max-w-4xl"
        data-testid="review-round-report"
        onCloseAutoFocus={(e) => {
          if (opener instanceof HTMLElement && opener !== document.body && opener.isConnected) {
            e.preventDefault();
            opener.focus();
          }
        }}
      >
        <ModalHeader icon={<FileClock size={18} />} title={`Review Round #${id}`} description={description} color="netbird" />
        <div className="px-8 pb-6 min-w-0">
          {isLoading ? (
            <div className="flex justify-center py-10"><Loader2 size={22} className="animate-spin text-nb-gray-400" /></div>
          ) : error ? (
            <p className="text-sm text-red-500">{(error as Error).message}</p>
          ) : (
            <div className="rounded-md border border-nb-gray-900 divide-y divide-nb-gray-900 overflow-hidden">
              {items.map((it) => (
                <div key={it.id} className="grid gap-x-6 gap-y-2 px-4 py-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
                  <div className="min-w-0">
                    <ReviewKindBadge item={it} />
                    <ReviewItemText item={it} className="mt-1.5" />
                  </div>
                  <ReviewDecision item={it} showDate />
                </div>
              ))}
              {!items.length && <p className="px-4 py-6 text-sm text-nb-gray-400">This round had no items.</p>}
            </div>
          )}
        </div>
        <ModalFooter className="items-center">
          <div className="flex w-full justify-end">
            <ModalClose asChild>
              <Button variant="secondary">Close</Button>
            </ModalClose>
          </div>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

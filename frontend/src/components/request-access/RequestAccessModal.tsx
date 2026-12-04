import { useState } from 'react';
import { AlertTriangle, KeyRound, X } from 'lucide-react';
import Badge from '@nb/components/Badge';
import Button from '@nb/components/Button';
import HelpText from '@nb/components/HelpText';
import { Label } from '@nb/components/Label';
import { Callout } from '@nb/components/Callout';
import { Modal, ModalClose, ModalContent, ModalFooter } from '@nb/components/modal/Modal';
import ModalHeader from '@nb/components/modal/ModalHeader';
import Separator from '@nb/components/Separator';
import { Textarea } from '@nb/components/Textarea';
import { NbDurationControl } from '@/components/access/NbDurationControl';
import { NbTargetSearch } from '@/components/access/NbTargetSearch';
import { TARGET_META } from '@/components/access/targets';
import { DEFAULT_DURATION, type DurationState } from '@/lib/duration';
import { useCreateAccessRequest } from '@/lib/mutations';
import { proposedMinutes, submitOutcomeMessage, targetSignature } from '@/lib/requestAccess';
import type { GrantTarget } from '@/lib/types';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialTargets: GrantTarget[];
  onSubmitted: (message: string) => void;
};

export function RequestAccessModal({ open, onOpenChange, initialTargets, onSubmitted }: Props) {
  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      {open && <RequestAccessForm initialTargets={initialTargets} onSubmitted={onSubmitted} />}
    </Modal>
  );
}

function RequestAccessForm({ initialTargets, onSubmitted }: Pick<Props, 'initialTargets' | 'onSubmitted'>) {
  const create = useCreateAccessRequest();
  const [targets, setTargets] = useState<GrantTarget[]>(initialTargets);
  const [reason, setReason] = useState('');
  const [duration, setDuration] = useState<DurationState>(DEFAULT_DURATION);
  const [error, setError] = useState('');

  const submit = async () => {
    if (!targets.length) { setError('Add at least one thing to request.'); return; }
    if (!reason.trim()) { setError('Please add a reason for this request.'); return; }
    setError('');
    try {
      const res = await create.mutateAsync({ targets, reason: reason.trim(), requestedMinutes: proposedMinutes(duration) });
      onSubmitted(submitOutcomeMessage(res));
    } catch (e) {
      setError('Failed: ' + (e as Error).message);
    }
  };

  return (
    <ModalContent maxWidthClass="max-w-xl">
      <ModalHeader
        icon={<KeyRound size={18} />}
        title="Request Access"
        description="Ask for temporary access to a resource, network or access profile."
        color="netbird"
      />
      <Separator />
      <div className="px-8 max-sm:px-4 py-6 flex flex-col gap-6">
        <div>
          <Label as="div">What Do You Need Access To?</Label>
          <HelpText>Start typing - pick one or more resources, networks or access profiles.</HelpText>
          <NbTargetSearch chosen={targets} onPick={(t) => setTargets((prev) => [...prev, t])} />
          {targets.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2" data-testid="request-picked-targets">
              {targets.map((t, i) => (
                <Badge key={`${targetSignature(t)}-${i}`} variant="gray" className="max-w-full !py-1 !pl-2.5 !pr-1.5 gap-1.5">
                  <span className="shrink-0">{TARGET_META[t.type].icon}</span>
                  <span className="min-w-0 truncate">{t.name}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${t.name}`}
                    title="Remove"
                    onClick={() => setTargets((prev) => prev.filter((_, idx) => idx !== i))}
                    className="shrink-0 rounded p-0.5 text-nb-gray-400 hover:text-red-500 transition-colors"
                  >
                    <X size={12} />
                  </button>
                </Badge>
              ))}
            </div>
          )}
        </div>
        <div>
          <Label as="div">For How Long?</Label>
          <HelpText>Your proposed duration - an admin can adjust it on approval.</HelpText>
          <NbDurationControl value={duration} onChange={setDuration} />
        </div>
        <div>
          <Label htmlFor="request-access-reason">Reason</Label>
          <HelpText>Explain why you need this - it helps the approver decide.</HelpText>
          <Textarea
            id="request-access-reason"
            value={reason}
            rows={3}
            placeholder="Why do you need this? Ticket #..."
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        {error && (
          <Callout variant="error" icon={<AlertTriangle size={14} className="shrink-0 relative top-[3px]" />}>
            {error}
          </Callout>
        )}
      </div>
      <ModalFooter className="items-center">
        <div className="flex gap-3 w-full justify-end">
          <ModalClose asChild={true}>
            <Button variant="secondary">Cancel</Button>
          </ModalClose>
          <Button
            variant="primary"
            data-testid="request-access-submit"
            disabled={create.isPending || !targets.length || !reason.trim()}
            onClick={submit}
          >
            <KeyRound size={16} />
            {create.isPending ? 'Submitting...' : 'Submit Request'}
          </Button>
        </div>
      </ModalFooter>
    </ModalContent>
  );
}

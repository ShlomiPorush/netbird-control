import { useState } from 'react';
import { AlertTriangle, MonitorSmartphone } from 'lucide-react';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import { Checkbox } from '@nb/components/Checkbox';
import HelpText from '@nb/components/HelpText';
import { Label } from '@nb/components/Label';
import { Modal, ModalClose, ModalContent, ModalFooter } from '@nb/components/modal/Modal';
import ModalHeader from '@nb/components/modal/ModalHeader';
import Paragraph from '@nb/components/Paragraph';
import Separator from '@nb/components/Separator';
import { Textarea } from '@nb/components/Textarea';
import { NbDurationControl } from '@/components/access/NbDurationControl';
import { DEFAULT_DURATION, type DurationState } from '@/lib/duration';
import { formatMaybeDate } from '@/lib/logfmt';
import { useCreateAccessRequest } from '@/lib/mutations';
import { peerLabel, proposedMinutes } from '@/lib/requestAccess';
import type { Peer } from '@/lib/types';

export function BypassRequestModal({ peer, onClose }: { peer: Peer | null; onClose: () => void }) {
  return (
    <Modal open={!!peer} onOpenChange={(open) => { if (!open) onClose(); }}>
      {peer && <BypassRequestForm key={peer.id} peer={peer} onDone={onClose} />}
    </Modal>
  );
}

function BypassRequestForm({ peer, onDone }: { peer: Peer; onDone: () => void }) {
  const create = useCreateAccessRequest();
  const isExtension = !!peer.force_approved;
  const [reason, setReason] = useState('');
  const [duration, setDuration] = useState<DurationState>(DEFAULT_DURATION);
  const [tempDevice, setTempDevice] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    if (!reason.trim()) {
      setError(isExtension ? 'Please explain why more time is needed.' : 'Please explain why this device should be bypassed.');
      return;
    }
    setError('');
    try {
      await create.mutateAsync({
        kind: 'bypass',
        targets: [{ type: 'peer', id: peer.id, name: peerLabel(peer) }],
        reason: reason.trim(),
        requestedMinutes: proposedMinutes(duration),
        tempDevice: isExtension ? undefined : tempDevice,
      });
      onDone();
    } catch (e) {
      setError('Failed: ' + (e as Error).message);
    }
  };

  return (
    <ModalContent maxWidthClass="max-w-xl">
      <ModalHeader
        icon={<MonitorSmartphone size={18} />}
        title={isExtension ? 'Request Bypass Extension' : 'Request Device Bypass'}
        description={`${peerLabel(peer)} · ${peer.ip}`}
        color="netbird"
        truncate={true}
      />
      <Separator />
      <div className="px-8 max-sm:px-4 py-6 flex flex-col gap-6">
        {isExtension ? (
          <Paragraph className="text-sm !block">
            This device&apos;s bypass ends{' '}
            {peer.bypass_expires_at ? <b className="font-medium text-nb-gray-100">{formatMaybeDate(peer.bypass_expires_at)}</b> : 'soon'}.
            An approver will review your request; if approved, the bypass gets a <b className="font-medium text-nb-gray-100">new duration</b> starting from the approval.
          </Paragraph>
        ) : (
          <Paragraph className="text-sm !block">
            This device failed compliance checks. An approver will review your request; if approved, the
            device is <b className="font-medium text-nb-gray-100">bypassed</b> and can connect despite the failing checks.
          </Paragraph>
        )}
        {isExtension && peer.bypass_temp_device && (
          <Callout variant="warning" icon={<AlertTriangle size={14} className="shrink-0 relative top-[3px]" />}>
            <b className="font-medium">Temporary Device</b> - it will still be deleted automatically when the extended period ends.
          </Callout>
        )}
        {peer.disapproval_reason && (
          <Callout variant="warning" icon={<AlertTriangle size={14} className="shrink-0 relative top-[3px]" />}>
            Why it&apos;s blocked: {peer.disapproval_reason}
          </Callout>
        )}
        <div>
          <Label as="div">For How Long?</Label>
          <HelpText>Your proposed duration - the approver can adjust it on approval.</HelpText>
          <NbDurationControl value={duration} onChange={setDuration} />
        </div>
        <div>
          <Label htmlFor="bypass-reason">Reason</Label>
          <HelpText>
            {isExtension ? 'Explain why more time is needed - it helps the approver decide.' : 'Explain why the bypass is needed - it helps the approver decide.'}
          </HelpText>
          <Textarea
            id="bypass-reason"
            value={reason}
            rows={3}
            placeholder="e.g. AV agent is being reinstalled, need access for today's deployment..."
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        {!isExtension && (
          <div className="flex items-start gap-3">
            <Checkbox
              id="bypass-temp-device"
              className="mt-0.5"
              checked={tempDevice}
              onCheckedChange={(v) => setTempDevice(v === true)}
              data-testid="bypass-temp-device"
            />
            <div>
              <Label htmlFor="bypass-temp-device" className="cursor-pointer">Temporary Device</Label>
              <HelpText margin={false}>
                The device will be <b className="font-medium">deleted automatically</b> from NetBird when the approved bypass period ends
                (it will have to re-enroll to come back).
              </HelpText>
            </div>
          </div>
        )}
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
            data-testid="bypass-submit"
            disabled={create.isPending || !reason.trim()}
            onClick={submit}
          >
            {create.isPending ? 'Submitting...' : 'Submit Request'}
          </Button>
        </div>
      </ModalFooter>
    </ModalContent>
  );
}

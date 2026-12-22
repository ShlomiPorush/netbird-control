import { useState, type ReactNode } from 'react';
import { Inbox, MonitorSmartphone } from 'lucide-react';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import { Input } from '@nb/components/Input';
import { Modal, ModalClose, ModalContent, ModalFooter } from '@nb/components/modal/Modal';
import ModalHeader from '@nb/components/modal/ModalHeader';
import { SelectDropdown } from '@nb/components/select/SelectDropdown';
import { cn } from '@nb/utils/helpers';
import { DurationField, FormField, TargetChipList, TargetSearchField } from '@/components/access/AccessFormParts';
import { RequestStatusBadge, SmallBadge, TargetsCell } from '@/components/access/AccessCells';
import {
  bypassDurationOptions, droppedTargets, durationText, initialBypassMinutes, removedTargets, sameTarget, targetNames,
} from '@/lib/accessManagement';
import { durationFromMinutes, durationPayload, type DurationState } from '@/lib/duration';
import { formatMaybeDate } from '@/lib/logfmt';
import { useApproveRequest, useDenyRequest } from '@/lib/mutations';
import { usePeers } from '@/lib/queries';
import type { AccessRequest, GrantTarget, Peer } from '@/lib/types';

const CARD = 'rounded-md border border-nb-gray-900 bg-nb-gray-930/40 p-4 text-sm flex flex-col gap-2 min-w-0';

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2 min-w-0">
      <span className="text-nb-gray-400 shrink-0">{label}</span>
      <div className="min-w-0 text-nb-gray-200 break-words">{children}</div>
    </div>
  );
}

function DeviceValue({ label, value, mono, dot }: { label: string; value: string; mono?: boolean; dot?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 min-w-0">
      <span className="shrink-0 text-nb-gray-400">{label}</span>
      <span title={value} className={cn('min-w-0 truncate text-right text-nb-gray-200', mono && 'font-mono text-[0.78rem]')}>
        {dot !== undefined && (
          <span className={cn('inline-block h-2 w-2 rounded-full mr-1.5 align-middle', dot ? 'bg-green-500' : 'bg-nb-gray-600')} />
        )}
        {value}
      </span>
    </div>
  );
}

function groupName(g: unknown): string {
  return typeof g === 'string' ? g : (g as { name?: string })?.name || '';
}

function DeviceDetails({ device, extendBypass }: { device: Peer | undefined; extendBypass?: boolean }) {
  const groups = device?.groups || [];
  return (
    <div className={CARD} data-testid="request-device">
      <div className="flex items-center gap-2 font-medium text-nb-gray-100">
        <MonitorSmartphone size={14} className="text-nb-gray-400" /> Device Details
      </div>
      {!device ? (
        <p className="text-nb-gray-400">Device not found - it may have been removed from NetBird.</p>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-y-1.5 text-[0.82rem]">
            <DeviceValue label="Status" value={device.connected ? 'Online' : `Offline · last seen ${formatMaybeDate(device.last_seen)}`} dot={device.connected} />
            <DeviceValue label="OS" value={device.os || '-'} />
            <DeviceValue label="Agent Version" value={device.version || '-'} />
            <DeviceValue label="Public IP" value={device.connection_ip || '-'} mono />
            <DeviceValue label="Location" value={device.geo || '-'} />
            <DeviceValue label="Last Login" value={formatMaybeDate(device.last_login)} />
            {extendBypass && <DeviceValue label="Current Bypass Ends" value={formatMaybeDate(device.bypass_expires_at || '')} />}
          </div>
          {groups.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[0.74rem] text-nb-gray-400">Groups:</span>
              {groups.slice(0, 6).map((g) => <SmallBadge key={groupName(g)} variant="gray">{groupName(g)}</SmallBadge>)}
              {groups.length > 6 && <span className="text-[0.72rem] text-nb-gray-400">+{groups.length - 6} more</span>}
            </div>
          )}
          {device.disapproval_reason && (
            <Callout variant="warning" className="!py-2 !px-3 text-[0.8rem]">
              <span><b>Why it&apos;s blocked:</b> {device.disapproval_reason}</span>
            </Callout>
          )}
        </>
      )}
    </div>
  );
}

function RequesterCard({ request, showTargets }: { request: AccessRequest; showTargets: boolean }) {
  const isBypass = request.kind === 'bypass';
  const granted = request.status === 'approved' && request.approvedTargets?.length ? request.approvedTargets : request.targets;
  const dropped = droppedTargets(request);
  return (
    <div className={CARD} data-testid="request-requester">
      <Row label="Requester:">
        {request.requesterName}
        {request.requesterEmail && <span className="text-nb-gray-400"> ({request.requesterEmail})</span>}
      </Row>
      {showTargets && (
        <>
          <Row label={isBypass ? 'Device:' : request.status === 'approved' ? 'Granted:' : 'Access to:'}>
            <TargetsCell targets={granted} />
          </Row>
          {dropped.length > 0 && (
            <div className="text-[0.78rem] text-amber-500">Requested but not granted: {targetNames(dropped)}</div>
          )}
        </>
      )}
      {request.reason && <Row label="Reason:">{request.reason}</Row>}
      <div className="text-nb-gray-400">
        {(!isBypass || request.requestedMinutes > 0) && (
          <>Requested: <span className="text-nb-gray-200">{request.requestedMinutes ? durationText(request.requestedMinutes) : 'unspecified'}</span> · </>
        )}
        {formatMaybeDate(request.createdAt)}
      </div>
    </div>
  );
}

function DecisionCard({ request }: { request: AccessRequest }) {
  return (
    <div className={CARD} data-testid="request-decision">
      <Row label="Status:"><RequestStatusBadge status={request.status} /></Row>
      {request.decidedBy && (
        <Row label="By:">
          {request.decidedBy}
          {request.decidedAt && <span className="text-nb-gray-400"> · {formatMaybeDate(request.decidedAt)}</span>}
          {request.decidedVia && <span className="text-nb-gray-400"> · via {request.decidedVia}</span>}
        </Row>
      )}
      {request.status === 'approved' && request.approvedMinutes != null && (
        <Row label="Granted:">
          {request.approvedMinutes === 0 ? 'Unlimited' : durationText(request.approvedMinutes)}
          {request.approvedMinutes !== (request.requestedMinutes || 0) && request.requestedMinutes > 0 && (
            <span className="text-nb-gray-400"> · requested {durationText(request.requestedMinutes)}</span>
          )}
        </Row>
      )}
      {request.decisionNote && <Row label="Note:">{request.decisionNote}</Row>}
    </div>
  );
}

export function RequestReviewModal({ request, onClose }: { request: AccessRequest; onClose: () => void }) {
  const approve = useApproveRequest();
  const deny = useDenyRequest();
  const pending = request.status === 'pending';
  const isBypass = request.kind === 'bypass';
  const busy = approve.isPending || deny.isPending;
  const [duration, setDuration] = useState<DurationState>(durationFromMinutes(request.requestedMinutes));
  const [bypassMinutes, setBypassMinutes] = useState(initialBypassMinutes(request.requestedMinutes));
  const [targets, setTargets] = useState<GrantTarget[]>(request.targets || []);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const peers = usePeers(isBypass).data || [];
  const device = isBypass ? peers.find((p) => p.id === request.targets[0]?.id) : undefined;
  const removed = removedTargets(request.targets || [], targets);
  const wide = isBypass || pending;

  const doApprove = async () => {
    if (isBypass) {
      setError('');
      try {
        await approve.mutateAsync({ id: request.id, payload: bypassMinutes > 0 ? { durationMinutes: bypassMinutes } : {} });
        onClose();
      } catch (e) {
        setError('Failed: ' + (e as Error).message);
      }
      return;
    }
    const dp = durationPayload(duration);
    if (!dp) { setError('Set a valid future expiry.'); return; }
    if (!targets.length) { setError('Add at least one target - or deny the request.'); return; }
    setError('');
    try {
      await approve.mutateAsync({ id: request.id, payload: { ...dp, targets } });
      onClose();
    } catch (e) {
      setError('Failed: ' + (e as Error).message);
    }
  };

  const doDeny = async () => {
    setError('');
    try {
      await deny.mutateAsync({ id: request.id, reason: reason.trim() });
      onClose();
    } catch (e) {
      setError('Failed: ' + (e as Error).message);
    }
  };

  const denyField = (
    <FormField label="Deny Reason (Optional)" help="Shown to the requester if you deny.">
      <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why is this denied?" data-testid="request-deny-reason" />
    </FormField>
  );

  let left: ReactNode;
  let right: ReactNode;
  if (isBypass) {
    left = (
      <>
        <DeviceDetails device={device} extendBypass={request.extendBypass} />
        {pending && <RequesterCard request={request} showTargets />}
      </>
    );
    right = pending ? (
      <>
        {request.tempDevice && (
          <Callout variant="warning" className="text-[0.8rem]">
            <span>
              <b>Temporary Device</b> - when the bypass duration ends, the device is <b>deleted</b> from NetBird
              automatically (not just blocked). An unlimited bypass is therefore not available.
            </span>
          </Callout>
        )}
        <FormField
          label="Bypass Duration"
          help={request.tempDevice
            ? 'When this passes the device is DELETED from NetBird automatically.'
            : 'The bypass is revoked automatically when this passes - the device is blocked again until compliant. Unlimited = until removed manually or the device becomes compliant.'}
        >
          <SelectDropdown
            value={String(bypassMinutes)}
            onChange={(v) => setBypassMinutes(Number(v))}
            options={bypassDurationOptions(request.requestedMinutes, !!request.tempDevice)}
            data-testid="request-bypass-duration"
          />
        </FormField>
        {denyField}
      </>
    ) : (
      <>
        <RequesterCard request={request} showTargets />
        <DecisionCard request={request} />
      </>
    );
  } else if (pending) {
    left = (
      <>
        <RequesterCard request={request} showTargets={false} />
        <FormField label="Granted Targets" help="Prefilled with the request - remove or add targets; removed items are simply not granted.">
          <TargetSearchField forRequest chosen={targets} onPick={(t) => setTargets((p) => [...p, t])} />
          <TargetChipList
            targets={targets}
            onRemove={(i) => setTargets((p) => p.filter((_, idx) => idx !== i))}
            toneOf={(t) => ((request.targets || []).some((r) => sameTarget(r, t)) ? 'default' : 'added')}
          />
          {removed.length > 0 && (
            <p className="mt-1.5 text-[0.78rem] text-amber-500">Removed from the request: {targetNames(removed)}</p>
          )}
        </FormField>
      </>
    );
    right = (
      <>
        <FormField label="Duration" help="Prefilled with the requested length - adjust as needed.">
          <DurationField value={duration} onChange={setDuration} />
        </FormField>
        {denyField}
      </>
    );
  } else {
    left = (
      <>
        <RequesterCard request={request} showTargets />
        <DecisionCard request={request} />
      </>
    );
  }

  const title = isBypass ? (request.extendBypass ? 'Bypass Extension Request' : 'Device Bypass Request') : 'Access Request';

  return (
    <Modal open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <ModalContent maxWidthClass={wide ? 'max-w-4xl' : 'max-w-xl'} data-testid="request-review">
        <ModalHeader icon={<Inbox size={18} />} title={title} description={`From ${request.requesterName}`} color="netbird" />
        <div className="px-8 pb-6 flex flex-col gap-5 min-w-0">
          {isBypass && pending && (
            <p className="text-sm text-nb-gray-300">
              {request.extendBypass
                ? <>The device already has a <b>timed bypass</b> and the requester asks for more time. Approving restarts the bypass with the duration you pick below.</>
                : <>The requester&apos;s device failed compliance checks. Approving <b>bypasses</b> it in NetBird so it can connect despite the failing checks.</>}
            </p>
          )}
          {wide ? (
            <div className="grid md:grid-cols-2 gap-x-6 gap-y-5 items-start min-w-0">
              <div className="flex flex-col gap-5 min-w-0">{left}</div>
              <div className="flex flex-col gap-5 min-w-0">{right}</div>
            </div>
          ) : (
            <div className="flex flex-col gap-5 min-w-0">{left}</div>
          )}
          {error && <Callout variant="error" data-testid="request-review-error">{error}</Callout>}
        </div>
        <ModalFooter className="items-center gap-3">
          {pending ? (
            <>
              <div className="w-full">
                <Button variant="danger-outline" onClick={() => void doDeny()} disabled={busy} data-testid="request-deny">
                  {deny.isPending ? 'Denying...' : 'Deny'}
                </Button>
              </div>
              <div className="flex gap-3 w-full justify-end">
                <ModalClose asChild>
                  <Button variant="secondary" disabled={busy}>Cancel</Button>
                </ModalClose>
                <Button variant="primary" onClick={() => void doApprove()} disabled={busy} data-testid="request-approve">
                  {approve.isPending ? 'Approving...' : isBypass ? 'Approve Device' : 'Approve & Grant'}
                </Button>
              </div>
            </>
          ) : (
            <div className="flex w-full justify-end">
              <ModalClose asChild>
                <Button variant="secondary">Close</Button>
              </ModalClose>
            </div>
          )}
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

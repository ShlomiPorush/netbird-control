import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, Ban, CheckCircle2, ChevronDown, ChevronRight, ChevronUp, History, KeyRound, MonitorSmartphone, X } from 'lucide-react';
import { useMyAccessRequests, usePeers } from '@/lib/queries';
import { useCancelAccessRequest, useCreateAccessRequest, useNetbirdRefresh, useRevokeBypass } from '@/lib/mutations';
import { useConfirm } from '@/contexts/ConfirmContext';
import { useViewer } from '@/contexts/ViewerContext';
import type { AccessRequest, AccessRequestStatus, GrantTarget, Peer } from '@/lib/types';
import { Badge, Button, Checkbox, Field, IconButton, LoadingState, Modal, SelectMenu, Textarea } from '@/components/ui';
import { DurationChoices } from '@/components/access/DurationChoices';
import { TARGET_META, TargetChips } from '@/components/access/targets';
import { TargetSearch } from '@/components/access/TargetSearch';
import { FLOW_BUTTON, FlowCard, FlowTile } from '@/components/remote/flow';
import { DEFAULT_DURATION, type DurationState } from '@/lib/duration';
import { formatMaybeDate } from '@/lib/logfmt';
import {
  droppedCount, durationDiffers, durationLabel, hasPendingBypass, ownDevices, peerLabel, presetTargetFromParams,
  proposedMinutes, REQUEST_STATUSES, shownTargets, splitBlockedDevices, submitOutcomeMessage,
} from '@/lib/requestAccess';
import { ucLabel } from '@/lib/str';
import { cn } from '@/lib/cn';

const STATUS_TONE: Record<AccessRequestStatus, 'green' | 'gray' | 'red' | 'orange'> = {
  pending: 'orange', approved: 'green', denied: 'red', cancelled: 'gray', expired: 'gray',
};

const OUTCOME_VISIBLE_MS = 5000;

export default function RequestAccess() {
  const create = useCreateAccessRequest();
  const { mutateAsync: cancelRequest } = useCancelAccessRequest();
  const revokeBypass = useRevokeBypass();
  const { mutate: refreshNetbird } = useNetbirdRefresh();
  const confirm = useConfirm();
  const { viewer, restricted, can } = useViewer();
  const { data: mine, isLoading } = useMyAccessRequests();
  const peers = usePeers().data;

  const [searchParams, setSearchParams] = useSearchParams();
  const [presetTarget] = useState(() => presetTargetFromParams(searchParams));
  const [targets, setTargets] = useState<GrantTarget[]>(presetTarget ? [presetTarget] : []);
  const [reason, setReason] = useState('');
  const [duration, setDuration] = useState<DurationState>(DEFAULT_DURATION);
  const [formKey, setFormKey] = useState(0);
  const [error, setError] = useState('');
  const [outcome, setOutcome] = useState('');
  const [bypassFor, setBypassFor] = useState<Peer | null>(null);
  const [showStale, setShowStale] = useState(false);
  const [showRequests, setShowRequests] = useState(false);

  useEffect(() => {
    if (presetTarget && searchParams.has('type')) setSearchParams({}, { replace: true });
  }, [presetTarget, searchParams, setSearchParams]);

  useEffect(() => {
    refreshNetbird();
  }, [refreshNetbird]);

  useEffect(() => {
    if (!outcome) return;
    const timer = setTimeout(() => setOutcome(''), OUTCOME_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [outcome]);

  const requests = mine ?? [];
  const myDevices = useMemo(
    () => ownDevices(peers || [], viewer.email, !restricted || can('peers.all') || can('networks.manage')),
    [peers, viewer.email, restricted, can],
  );
  const blocked = useMemo(() => splitBlockedDevices(myDevices), [myDevices]);
  const bypassed = useMemo(() => myDevices.filter((p) => p.force_approved), [myDevices]);
  const isRequested = (peerId: string) => hasPendingBypass(requests, peerId);
  const pendingCount = requests.filter((r) => r.status === 'pending').length;

  const submit = async () => {
    if (!targets.length) { setError('Add at least one thing to request.'); return; }
    if (!reason.trim()) { setError('Please add a reason for this request.'); return; }
    setError('');
    try {
      const res = await create.mutateAsync({ targets, reason: reason.trim(), requestedMinutes: proposedMinutes(duration) });
      setTargets([]);
      setReason('');
      setDuration(DEFAULT_DURATION);
      setFormKey((k) => k + 1);
      setOutcome(submitOutcomeMessage(res));
    } catch (err) {
      setError('Failed: ' + (err as Error).message);
    }
  };

  const onCancel = async (r: AccessRequest) => {
    const ok = await confirm({ title: 'Cancel Request', message: 'Withdraw this pending access request?', confirmText: 'Cancel Request' });
    if (!ok) return;
    try { await cancelRequest(r.id); }
    catch (err) { await confirm({ title: 'Failed to Cancel the Request', message: (err as Error).message, confirmText: 'OK' }); }
  };

  const onRevokeBypass = async (p: Peer) => {
    const ok = await confirm({
      title: 'Revoke Bypass',
      message: `Remove the compliance bypass from "${peerLabel(p)}"? The device will be blocked again until it passes the compliance checks.`,
      confirmText: 'Revoke Bypass',
    });
    if (!ok) return;
    try { await revokeBypass.mutateAsync(p.id); }
    catch (err) { await confirm({ title: 'Failed to Remove the Bypass', message: (err as Error).message, confirmText: 'OK' }); }
  };

  const blockedRow = (p: Peer) => (
    <BlockedDeviceRow key={p.id} peer={p} requested={isRequested(p.id)} onRequestBypass={() => setBypassFor(p)} />
  );

  return (
    <div className="flex w-full max-w-[460px] flex-col">
      <FlowCard>
        <div className="mb-6 flex flex-col items-center text-center">
          <FlowTile icon={<KeyRound size={28} />} large />
          <h1 className="mt-4 text-[1.75rem] font-bold tracking-tight text-nb-gray-900 dark:text-nb-gray-50">Request Access</h1>
          <p className="mt-2 max-w-sm text-[0.92rem] leading-relaxed text-nb-gray-500 dark:text-nb-gray-400">
            Ask for temporary access to a resource, network or access profile. An admin approves it, and it auto-expires.
          </p>
        </div>

        {(blocked.recent.length > 0 || blocked.stale.length > 0 || bypassed.length > 0) && (
          <div className="mb-6 flex flex-col gap-2.5">
            {blocked.recent.map(blockedRow)}
            {blocked.stale.length > 0 && (
              <div>
                <button type="button" onClick={() => setShowStale((v) => !v)} aria-expanded={showStale}
                  className="inline-flex items-center gap-1.5 text-left text-[0.8rem] text-nb-gray-500 hover:text-nb-gray-700 dark:hover:text-nb-gray-300 transition-colors">
                  {showStale ? <ChevronUp size={13} className="shrink-0" /> : <ChevronDown size={13} className="shrink-0" />}
                  {blocked.stale.length} blocked device{blocked.stale.length === 1 ? '' : 's'} with no recent connection attempt
                </button>
                {showStale && <div className="mt-2 flex flex-col gap-2.5">{blocked.stale.map(blockedRow)}</div>}
              </div>
            )}
            {bypassed.map((p) => (
              <BypassedDeviceRow
                key={p.id}
                peer={p}
                extensionPending={isRequested(p.id)}
                onRequestExtension={() => setBypassFor(p)}
                onRevoke={() => onRevokeBypass(p)}
                revoking={revokeBypass.isPending}
              />
            ))}
          </div>
        )}

        <div className="flex flex-col gap-4">
          <Field label="What Do You Need Access To?" hint="Start typing - pick one or more resources, networks or access profiles.">
            <TargetSearch chosen={targets} onPick={(t) => setTargets((prev) => [...prev, t])} />
            {targets.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1.5">
                {targets.map((t, i) => (
                  <span key={`${t.type}-${t.id}-${i}`} className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-nb-gray-200 dark:border-nb-gray-800 bg-nb-gray-50 dark:bg-nb-gray-900 pl-2 pr-1 py-1 text-[0.78rem]">
                    <span className="shrink-0 text-nb-gray-400">{TARGET_META[t.type].icon}</span>
                    <span className="min-w-0 truncate text-nb-gray-700 dark:text-nb-gray-200">{t.name}</span>
                    <button type="button" aria-label={`Remove ${t.name}`} title="Remove"
                      onClick={() => setTargets((prev) => prev.filter((_, idx) => idx !== i))}
                      className="shrink-0 text-nb-gray-400 hover:text-red-500">
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </Field>
          <Field label="For How Long?" hint="Your proposed duration - an admin can adjust it on approval.">
            <DurationChoices key={formKey} value={duration} onChange={setDuration} />
          </Field>
          <Field label="Reason" hint="Explain why you need this - it helps the approver decide.">
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} placeholder="Why do you need this? Ticket #..." className="rounded-lg!" />
          </Field>
          {error && <p className="text-sm text-red-500">{error}</p>}
          {outcome && (
            <p role="status" className="flex items-start gap-2 rounded-lg border border-green-500/30 bg-green-500/10 px-3 py-2.5 text-sm text-green-700 dark:text-green-400">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0" /> {outcome}
            </p>
          )}
          <Button variant="primary" onClick={submit} className={FLOW_BUTTON} disabled={create.isPending || !targets.length || !reason.trim()}>
            <KeyRound size={17} /> {create.isPending ? 'Submitting...' : 'Submit Request'}
          </Button>
        </div>

        <div className="mt-6 border-t border-nb-gray-100 dark:border-nb-gray-900 pt-4">
          <button type="button" onClick={() => setShowRequests(true)}
            className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-nb-gray-100 dark:hover:bg-nb-gray-900 transition-colors">
            <History size={18} className="shrink-0 text-nb-gray-500" />
            <span className="flex-1 text-[0.95rem] font-semibold text-nb-gray-900 dark:text-nb-gray-50">My Requests</span>
            {pendingCount > 0 && <Badge tone="orange">{pendingCount} Pending</Badge>}
            {requests.length > 0 && <span className="text-sm text-nb-gray-500">{requests.length}</span>}
            <ChevronRight size={17} className="shrink-0 text-nb-gray-400" />
          </button>
        </div>
      </FlowCard>

      {showRequests && <MyRequestsPanel requests={requests} loading={isLoading} onCancel={onCancel} onClose={() => setShowRequests(false)} />}
      {bypassFor && <BypassModal peer={bypassFor} onClose={() => setBypassFor(null)} />}
    </div>
  );
}

function DeviceRow({ tone, icon, title, children, actions }: {
  tone: 'warning' | 'success';
  icon: ReactNode;
  title: string;
  children: ReactNode;
  actions: ReactNode;
}) {
  return (
    <div className={cn(
      'flex flex-wrap items-start gap-x-3 gap-y-2.5 rounded-xl border p-3',
      tone === 'warning' ? 'border-amber-500/30 bg-amber-500/5' : 'border-green-500/30 bg-green-500/5',
    )}>
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div className="min-w-0 flex-1 basis-40">
        <div className="text-sm font-semibold text-nb-gray-900 dark:text-nb-gray-50 break-words">{title}</div>
        {children}
      </div>
      <div className="ml-auto flex flex-wrap items-center gap-1.5">{actions}</div>
    </div>
  );
}

function BlockedDeviceRow({ peer, requested, onRequestBypass }: { peer: Peer; requested: boolean; onRequestBypass: () => void }) {
  return (
    <DeviceRow
      tone="warning"
      icon={<AlertTriangle size={16} className="text-amber-500" />}
      title={`${peerLabel(peer)} is blocked by compliance checks`}
      actions={requested
        ? <Badge tone="orange">Requested</Badge>
        : <Button size="sm" variant="secondary" onClick={onRequestBypass}>Request Bypass</Button>}
    >
      {peer.disapproval_reason && <div className="mt-0.5 text-[0.8rem] text-amber-700 dark:text-amber-400 break-words">{peer.disapproval_reason}</div>}
      <div className="mt-0.5 text-[0.75rem] text-nb-gray-500 dark:text-nb-gray-400 break-words">
        {[peer.ip, peer.hostname !== peer.name && peer.hostname, [peer.os, peer.version].filter(Boolean).join(' '), peer.connected ? 'Connected now' : `Seen ${formatMaybeDate(peer.last_seen)}`].filter(Boolean).join(' · ')}
      </div>
    </DeviceRow>
  );
}

function BypassedDeviceRow({ peer, extensionPending, onRequestExtension, onRevoke, revoking }: {
  peer: Peer;
  extensionPending: boolean;
  onRequestExtension: () => void;
  onRevoke: () => void;
  revoking: boolean;
}) {
  return (
    <DeviceRow
      tone="success"
      icon={<CheckCircle2 size={16} className="text-green-500" />}
      title={`${peerLabel(peer)} is bypassed`}
      actions={<>
        {peer.bypass_expires_at && (extensionPending
          ? <Badge tone="gray">Extension Pending</Badge>
          : <Button size="sm" variant="secondary" onClick={onRequestExtension}>Request Extension</Button>)}
        <Button size="sm" variant="secondary" onClick={onRevoke} disabled={revoking}>Revoke Bypass</Button>
      </>}
    >
      <div className="mt-0.5 font-mono text-[0.75rem] text-nb-gray-500 dark:text-nb-gray-400">{peer.ip}</div>
      {peer.bypass_temp_device && peer.bypass_expires_at && (
        <div className="mt-0.5 text-[0.75rem] text-amber-600 dark:text-amber-400">Temporary device - deleted automatically on {formatMaybeDate(peer.bypass_expires_at)}</div>
      )}
      {!peer.bypass_temp_device && peer.bypass_expires_at && (
        <div className="mt-0.5 text-[0.75rem] text-nb-gray-500 dark:text-nb-gray-400">Bypass ends {formatMaybeDate(peer.bypass_expires_at)}</div>
      )}
    </DeviceRow>
  );
}

function RequestItem({ request: r, onCancel }: { request: AccessRequest; onCancel: (r: AccessRequest) => void }) {
  const dropped = droppedCount(r);
  const duration = durationLabel(r);
  return (
    <div className="py-3 first:pt-1 last:pb-0">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <TargetChips targets={shownTargets(r)} />
          {r.kind === 'bypass' && r.extendBypass && <span className="block mt-1 text-[0.72rem] text-nb-gray-500">Bypass extension</span>}
          {r.kind === 'bypass' && r.tempDevice && <span className="block mt-1 text-[0.72rem] text-amber-600 dark:text-amber-400">Temporary device - deleted when the bypass expires</span>}
          {dropped > 0 && <span className="block mt-1 text-[0.72rem] text-nb-gray-500">{dropped} requested target{dropped === 1 ? ' was' : 's were'} not granted</span>}
        </div>
        <span className="shrink-0 inline-flex items-center gap-1.5">
          <Badge tone={STATUS_TONE[r.status]}>{ucLabel(r.status)}</Badge>
          {r.status === 'pending' && (
            <IconButton onClick={() => onCancel(r)} title="Cancel Request" aria-label="Cancel Request" className="hover:text-red-400 hover:border-red-500/30 hover:bg-red-500/10">
              <Ban size={15} />
            </IconButton>
          )}
        </span>
      </div>
      {r.reason && <div className="mt-1.5 text-[0.82rem] text-nb-gray-600 dark:text-nb-gray-300 break-words">{r.reason}</div>}
      {r.status === 'denied' && r.decisionNote && <div className="mt-1 text-[0.78rem] text-red-500 break-words">Denied: {r.decisionNote}</div>}
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 text-[0.76rem] text-nb-gray-500">
        <span>{formatMaybeDate(r.createdAt)}</span>
        {duration !== '-' && <span>· {duration}{durationDiffers(r) ? ` (requested ${r.requestedMinutes} min)` : ''}</span>}
      </div>
    </div>
  );
}

const ALL_STATUSES = 'all';
const STATUS_FILTER_OPTIONS = [
  { value: ALL_STATUSES, label: 'All Statuses' },
  ...REQUEST_STATUSES.map((s) => ({ value: s, label: ucLabel(s) })),
];

function MyRequestsPanel({ requests, loading, onCancel, onClose }: { requests: AccessRequest[]; loading: boolean; onCancel: (r: AccessRequest) => void; onClose: () => void }) {
  const [status, setStatus] = useState(ALL_STATUSES);
  const shown = status === ALL_STATUSES ? requests : requests.filter((r) => r.status === status);
  return (
    <Modal open onClose={onClose} placement="side" widthClass="sm:max-w-[440px]" icon={<History size={18} />} title="My Requests" subtitle={loading ? undefined : `${requests.length} request${requests.length === 1 ? '' : 's'}`}>
      <div className="flex flex-col gap-3">
        <div className="w-full sm:w-48">
          <SelectMenu searchable={false} value={status} onChange={setStatus} options={STATUS_FILTER_OPTIONS} />
        </div>
        {loading ? <LoadingState /> : !requests.length ? (
          <p className="py-4 text-center text-sm text-nb-gray-500">You haven&apos;t requested access yet.</p>
        ) : !shown.length ? (
          <p className="py-4 text-center text-sm text-nb-gray-500">No requests with this status.</p>
        ) : (
          <div className="divide-y divide-nb-gray-100 dark:divide-nb-gray-900">
            {shown.map((r) => <RequestItem key={r.id} request={r} onCancel={onCancel} />)}
          </div>
        )}
      </div>
    </Modal>
  );
}

function BypassModal({ peer, onClose }: { peer: Peer; onClose: () => void }) {
  const create = useCreateAccessRequest();
  const isExtension = !!peer.force_approved;
  const [reason, setReason] = useState('');
  const [duration, setDuration] = useState<DurationState>(DEFAULT_DURATION);
  const [tempDevice, setTempDevice] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    if (!reason.trim()) { setError(isExtension ? 'Please explain why more time is needed.' : 'Please explain why this device should be bypassed.'); return; }
    setError('');
    try {
      await create.mutateAsync({
        kind: 'bypass',
        targets: [{ type: 'peer', id: peer.id, name: peerLabel(peer) }],
        reason: reason.trim(),
        requestedMinutes: proposedMinutes(duration),
        tempDevice: isExtension ? undefined : tempDevice,
      });
      onClose();
    } catch (e) { setError('Failed: ' + (e as Error).message); }
  };

  return (
    <Modal open onClose={onClose} size="md" icon={<MonitorSmartphone size={18} />}
      title={isExtension ? 'Request Bypass Extension' : 'Request Device Bypass'}
      subtitle={`${peerLabel(peer)} · ${peer.ip}`}
      footer={<>
        <Button variant="secondary" size="sm" onClick={onClose}>Cancel</Button>
        <Button variant="primary" size="sm" onClick={submit} disabled={create.isPending || !reason.trim()}>{create.isPending ? 'Submitting...' : 'Submit Request'}</Button>
      </>}>
      <div className="flex flex-col gap-4">
        {isExtension ? (
          <p className="text-sm text-nb-gray-600 dark:text-nb-gray-300">
            This device&apos;s bypass ends {peer.bypass_expires_at ? <b>{formatMaybeDate(peer.bypass_expires_at)}</b> : 'soon'}.
            An approver will review your request; if approved, the bypass gets a <b>new duration</b> starting from the approval.
          </p>
        ) : (
          <p className="text-sm text-nb-gray-600 dark:text-nb-gray-300">
            This device failed compliance checks. An approver will review your request; if approved, the
            device is <b>bypassed</b> and can connect despite the failing checks.
          </p>
        )}
        {isExtension && peer.bypass_temp_device && (
          <p className="rounded-md border border-amber-500/30 bg-amber-500/5 px-2.5 py-1.5 text-[0.8rem] text-amber-600 dark:text-amber-400">
            <b>Temporary Device</b> - it will still be deleted automatically when the extended period ends.
          </p>
        )}
        {peer.disapproval_reason && (
          <p className="text-[0.82rem] text-amber-600 dark:text-amber-400">Why it&apos;s blocked: {peer.disapproval_reason}</p>
        )}
        <Field label="For How Long?" hint="Your proposed duration - the approver can adjust it on approval.">
          <DurationChoices value={duration} onChange={setDuration} />
        </Field>
        <Field label="Reason" hint={isExtension ? 'Explain why more time is needed - it helps the approver decide.' : 'Explain why the bypass is needed - it helps the approver decide.'}>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} placeholder="e.g. AV agent is being reinstalled, need access for today's deployment..." />
        </Field>
        {!isExtension && (
          <label className="flex items-start gap-2.5 cursor-pointer select-none">
            <Checkbox checked={tempDevice} onChange={(e) => setTempDevice(e.target.checked)} className="mt-0.5" />
            <span className="text-sm text-nb-gray-700 dark:text-nb-gray-200">
              Temporary Device
              <span className="block text-[0.8rem] text-nb-gray-500 mt-0.5">
                The device will be <b>deleted automatically</b> from NetBird when the approved bypass period ends
                (it will have to re-enroll to come back).
              </span>
            </span>
          </label>
        )}
        {error && <p className="text-sm text-red-500">{error}</p>}
      </div>
    </Modal>
  );
}

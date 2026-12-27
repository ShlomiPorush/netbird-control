import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useReturnFocusToOpener } from '@/lib/useReturnFocusToOpener';
import { flushSync } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { VisuallyHidden } from '@radix-ui/react-visually-hidden';
import { AlertTriangle, Ban, CheckCircle2, ChevronRight, History, KeyRound, MonitorSmartphone, X } from 'lucide-react';
import Badge, { type BadgeVariants } from '@nb/components/Badge';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import { Checkbox } from '@nb/components/Checkbox';
import { Modal, ModalClose, ModalContent, ModalFooter, ModalOverlay, ModalPortal } from '@nb/components/modal/Modal';
import ModalHeader from '@nb/components/modal/ModalHeader';
import { SelectDropdown } from '@nb/components/select/SelectDropdown';
import { Textarea } from '@nb/components/Textarea';
import { api } from '@/lib/api';
import { useMyAccessRequests, usePeers } from '@/lib/queries';
import { useCancelAccessRequest, useCreateAccessRequest, useNetbirdRefresh, useRevokeBypass } from '@/lib/mutations';
import { useConfirm } from '@/contexts/ConfirmContext';
import { useViewer } from '@/contexts/ViewerContext';
import type { AccessRequest, AccessRequestStatus, GrantTarget, Peer } from '@/lib/types';
import { NbScope } from '@/components/layout/NbScope';
import { DurationChoices } from '@/components/access/DurationChoices';
import { TARGET_META, TargetChips } from '@/components/access/targets';
import { TargetSearch } from '@/components/access/TargetSearch';
import { FLOW_BUTTON, FLOW_TEXTAREA, FlowCard, FlowField, FlowLoading, FlowTile, NB_SCOPE, NbControls } from '@/components/remote/flow';
import { DEFAULT_DURATION, type DurationState } from '@/lib/duration';
import { formatMaybeDate } from '@/lib/logfmt';
import {
  blockedDevices, droppedCount, durationDiffers, durationLabel, hasPendingBypass, ownDevices, peerLabel, presetTargetFromParams,
  proposedMinutes, REQUEST_STATUSES, shownTargets, submitOutcomeMessage, triedToConnectRecently,
} from '@/lib/requestAccess';
import { ucLabel } from '@/lib/str';
import { cn } from '@/lib/cn';

type BadgeVariant = NonNullable<BadgeVariants['variant']>;

const STATUS_VARIANT: Record<AccessRequestStatus, BadgeVariant> = {
  pending: 'netbird', approved: 'green', denied: 'red', cancelled: 'gray', expired: 'gray',
};

const OUTCOME_VISIBLE_MS = 5000;
const DEVICES_REFRESH_MS = 20_000;

type OpenPanel = 'blocked' | 'bypassed' | 'requests';

export default function RequestAccess() {
  return <NbScope><RequestAccessPage /></NbScope>;
}

function RequestAccessPage() {
  const create = useCreateAccessRequest();
  const { mutate: refreshNetbird } = useNetbirdRefresh();
  const { viewer, restricted, can } = useViewer();
  const { data: mine, isLoading } = useMyAccessRequests();
  const peers = usePeers(true, false, DEVICES_REFRESH_MS).data;

  const [searchParams, setSearchParams] = useSearchParams();
  const [presetTarget] = useState(() => presetTargetFromParams(searchParams));
  const [targets, setTargets] = useState<GrantTarget[]>([]);
  const [checkingPreset, setCheckingPreset] = useState(!!presetTarget);
  const [presetLimit, setPresetLimit] = useState('');
  const [reason, setReason] = useState('');
  const [duration, setDuration] = useState<DurationState>(DEFAULT_DURATION);
  const [formKey, setFormKey] = useState(0);
  const [error, setError] = useState('');
  const [outcome, setOutcome] = useState('');
  const [bypassFor, setBypassFor] = useState<Peer | null>(null);
  const [openPanel, setOpenPanel] = useState<OpenPanel | null>(null);

  useEffect(() => {
    if (presetTarget && searchParams.has('type')) setSearchParams({}, { replace: true });
  }, [presetTarget, searchParams, setSearchParams]);

  useEffect(() => {
    if (!presetTarget) return;
    let current = true;
    const { type, id } = presetTarget;
    api.get<{ message: string }>('/api/access-requests/limit', { type, id }).then((r) => r.message).catch(() => '').then((message) => {
      if (!current) return;
      setPresetLimit(message);
      if (!message) setTargets([presetTarget]);
      setCheckingPreset(false);
    });
    return () => { current = false; };
  }, [presetTarget]);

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
  const blocked = useMemo(() => blockedDevices(myDevices), [myDevices]);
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

        {blocked.length > 0 && (
          <BlockedNotice
            devices={blocked}
            allRequested={blocked.every((p) => isRequested(p.id))}
            onRequestBypass={() => (blocked.length === 1 ? setBypassFor(blocked[0]) : setOpenPanel('blocked'))}
          />
        )}

        <div className="flex flex-col gap-4">
          <FlowField label="What Do You Need Access To?" hint="Start typing - pick one or more resources, networks or access profiles.">
            <div className="flex flex-col gap-1.5">
              {checkingPreset
                ? <div role="status" className="py-2.5 text-sm text-nb-gray-500">Checking the link...</div>
                : <TargetSearch forRequest chosen={targets} onPick={(t) => setTargets((prev) => [...prev, t])} />}
              {presetLimit && <div role="status" className="mt-1"><Callout variant="warning">{presetLimit}</Callout></div>}
              {targets.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {targets.map((t, i) => (
                    <span key={`${t.type}-${t.id}-${i}`} className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-nb-gray-700 dark:border-nb-gray-800 bg-nb-gray-930 dark:bg-nb-gray-900 pl-2 pr-1 py-1 text-[0.78rem]">
                      <span className="shrink-0 text-nb-gray-500 dark:text-nb-gray-200">{TARGET_META[t.type].icon}</span>
                      <span className="min-w-0 truncate text-nb-gray-300 dark:text-nb-gray-100">{t.name}</span>
                      <button type="button" aria-label={`Remove ${t.name}`} title="Remove"
                        onClick={() => setTargets((prev) => prev.filter((_, idx) => idx !== i))}
                        className="shrink-0 text-nb-gray-500 hover:text-red-500 dark:text-nb-gray-200">
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </FlowField>
          <FlowField label="For How Long?" hint="Your proposed duration - an admin can adjust it on approval.">
            <DurationChoices key={formKey} value={duration} onChange={setDuration} />
          </FlowField>
          <FlowField label="Reason" hint="Explain why you need this - it helps the approver decide.">
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} placeholder="Why do you need this? Ticket #..." className={FLOW_TEXTAREA} />
          </FlowField>
          {error && <p className="text-sm text-red-500">{error}</p>}
          {outcome && (
            <p role="status" className="flex items-start gap-2 rounded-lg border border-green-500/30 bg-green-500/10 px-3 py-2.5 text-sm text-green-700 dark:text-green-400">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0" /> {outcome}
            </p>
          )}
          <NbControls>
            <Button variant="primary" size="sm" onClick={submit} className={FLOW_BUTTON} disabled={create.isPending || !targets.length || !reason.trim()}>
              <KeyRound size={17} /> {create.isPending ? 'Submitting...' : 'Submit Request'}
            </Button>
          </NbControls>
        </div>

        <div className="mt-6 border-t border-nb-gray-100 dark:border-nb-gray-900 pt-4">
          {bypassed.length > 0 && (
            <PanelLink icon={<CheckCircle2 size={18} />} label="Bypassed Devices" count={bypassed.length} onClick={() => setOpenPanel('bypassed')} />
          )}
          <PanelLink icon={<History size={18} />} label="My Requests" count={requests.length} onClick={() => setOpenPanel('requests')}
            badge={pendingCount > 0 && <Badge variant="netbird">{pendingCount} Pending</Badge>} />
        </div>
      </FlowCard>

      {openPanel === 'blocked' && <BlockedDevicesPanel devices={blocked} isRequested={isRequested} onRequestBypass={setBypassFor} onClose={() => setOpenPanel(null)} />}
      {openPanel === 'bypassed' && <BypassedDevicesPanel devices={bypassed} isRequested={isRequested} onRequestExtension={setBypassFor} onClose={() => setOpenPanel(null)} />}
      {openPanel === 'requests' && <MyRequestsPanel requests={requests} loading={isLoading} onClose={() => setOpenPanel(null)} />}
      {bypassFor && <BypassModal peer={bypassFor} onClose={() => setBypassFor(null)} />}
    </div>
  );
}

function PanelLink({ icon, label, badge, count, onClick }: { icon: ReactNode; label: string; badge?: ReactNode; count: number; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}
      className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-nb-gray-100 dark:hover:bg-nb-gray-900 transition-colors">
      <span className="shrink-0 text-nb-gray-500">{icon}</span>
      <span className="flex-1 text-[0.95rem] font-semibold text-nb-gray-900 dark:text-nb-gray-50">{label}</span>
      {badge && <NbControls>{badge}</NbControls>}
      {count > 0 && <span className="text-sm text-nb-gray-500">{count}</span>}
      <ChevronRight size={17} className="shrink-0 text-nb-gray-400" />
    </button>
  );
}

function RequestBypassAction({ requested, onClick }: { requested: boolean; onClick: () => void }) {
  return requested
    ? <Badge variant="netbird">Requested</Badge>
    : <Button size="xs" variant="secondary" onClick={onClick}>Request Bypass</Button>;
}

function BlockedNotice({ devices, allRequested, onRequestBypass }: { devices: Peer[]; allRequested: boolean; onRequestBypass: () => void }) {
  const recent = devices.some((p) => triedToConnectRecently(p));
  const single = devices.length === 1;
  return (
    <div className={cn(
      'mb-6 flex flex-wrap items-center gap-x-3 gap-y-2.5 rounded-xl border p-3',
      recent ? 'border-amber-500/30 bg-amber-500/5' : 'border-nb-gray-200 bg-nb-gray-50 dark:border-nb-gray-900 dark:bg-nb-gray-920',
    )}>
      <AlertTriangle size={17} className={cn('shrink-0', recent ? 'text-amber-500' : 'text-nb-gray-400')} />
      <div className="min-w-0 flex-1 basis-32">
        <div className="text-sm font-semibold text-nb-gray-900 dark:text-nb-gray-50 break-words">
          {single ? `${peerLabel(devices[0])} is blocked` : `${devices.length} of your devices are blocked`}
        </div>
        <div className="mt-0.5 text-[0.75rem] text-nb-gray-500 dark:text-nb-gray-400">
          {single ? 'Ask an admin to let it connect.' : 'Ask an admin to let them connect.'}
        </div>
      </div>
      <div className={cn(NB_SCOPE, 'ml-auto')}><RequestBypassAction requested={allRequested} onClick={onRequestBypass} /></div>
    </div>
  );
}

function DeviceItem({ peer, details, actions, children }: { peer: Peer; details: string; actions: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5 py-3 first:pt-0 last:pb-0">
      <div className="min-w-0 flex-1 basis-40">
        <div className="text-sm font-semibold text-nb-gray-100 break-words">{peerLabel(peer)}</div>
        <div className="mt-0.5 text-[0.75rem] text-nb-gray-400 break-words">{details}</div>
        {children}
      </div>
      <div className="ml-auto flex flex-wrap items-center gap-1.5">{actions}</div>
    </div>
  );
}

function BlockedDevicesPanel({ devices, isRequested, onRequestBypass, onClose }: {
  devices: Peer[];
  isRequested: (peerId: string) => boolean;
  onRequestBypass: (peer: Peer) => void;
  onClose: () => void;
}) {
  return (
    <SidePanel icon={<AlertTriangle size={18} />} title="Blocked Devices" description="Choose a device to request a bypass for." onClose={onClose}>
      {!devices.length ? (
        <div className="py-4 text-center text-sm text-nb-gray-400">No blocked devices.</div>
      ) : (
        <div className="divide-y divide-nb-gray-900">
          {devices.map((p) => (
            <DeviceItem
              key={p.id}
              peer={p}
              details={[p.ip, p.connected ? 'Connected now' : `Seen ${formatMaybeDate(p.last_seen)}`].filter(Boolean).join(' · ')}
              actions={<RequestBypassAction requested={isRequested(p.id)} onClick={() => onRequestBypass(p)} />}
            >
              {p.disapproval_reason && <div className="mt-0.5 text-[0.75rem] text-amber-700 dark:text-amber-400 break-words">{p.disapproval_reason}</div>}
            </DeviceItem>
          ))}
        </div>
      )}
    </SidePanel>
  );
}

function BypassedDevicesPanel({ devices, isRequested, onRequestExtension, onClose }: {
  devices: Peer[];
  isRequested: (peerId: string) => boolean;
  onRequestExtension: (peer: Peer) => void;
  onClose: () => void;
}) {
  const { mutateAsync: revokeBypass, isPending: revoking } = useRevokeBypass();
  const confirm = useConfirm();
  const [revokeError, setRevokeError] = useState('');

  const revoke = async (p: Peer) => {
    const ok = await confirm({
      title: 'Revoke Bypass',
      message: `Remove the compliance bypass from "${peerLabel(p)}"? The device will be blocked again until it passes the compliance checks.`,
      confirmText: 'Revoke Bypass',
    });
    if (!ok) return;
    setRevokeError('');
    try { await revokeBypass(p.id); }
    catch (err) { setRevokeError((err as Error).message); }
  };

  return (
    <SidePanel icon={<CheckCircle2 size={18} />} title="Bypassed Devices" description={`${devices.length} device${devices.length === 1 ? '' : 's'}`} busy={revoking} onClose={onClose}>
      <div className="flex flex-col gap-3">
        {revokeError && (
          <div role="alert">
            <Callout variant="error">
              <div className="font-medium">Failed to Remove the Bypass</div>
              {revokeError}
            </Callout>
          </div>
        )}
        {!devices.length ? (
          <div className="py-4 text-center text-sm text-nb-gray-400">No bypassed devices.</div>
        ) : (
          <div className="divide-y divide-nb-gray-900">
            {devices.map((p) => (
              <DeviceItem
                key={p.id}
                peer={p}
                details={p.ip ?? ''}
                actions={<>
                  {p.bypass_expires_at && (isRequested(p.id)
                    ? <Badge variant="gray">Extension Pending</Badge>
                    : <Button size="xs" variant="secondary" onClick={() => onRequestExtension(p)} disabled={revoking}>Request Extension</Button>)}
                  <Button size="xs" variant="secondary" onClick={() => revoke(p)} disabled={revoking}>Revoke Bypass</Button>
                </>}
              >
                {p.bypass_expires_at && (p.bypass_temp_device
                  ? <div className="mt-0.5 text-[0.75rem] text-amber-600 dark:text-amber-400">Temporary device - deleted automatically on {formatMaybeDate(p.bypass_expires_at)}</div>
                  : <div className="mt-0.5 text-[0.75rem] text-nb-gray-400">Bypass ends {formatMaybeDate(p.bypass_expires_at)}</div>)}
              </DeviceItem>
            ))}
          </div>
        )}
      </div>
    </SidePanel>
  );
}

function RequestItem({ request: r, confirming, busy, onAsk, onBack, onConfirm }: {
  request: AccessRequest;
  confirming: boolean;
  busy: boolean;
  onAsk: () => void;
  onBack: () => void;
  onConfirm: () => Promise<void>;
}) {
  const askRef = useRef<HTMLButtonElement>(null);
  const dropped = droppedCount(r);
  const duration = durationLabel(r);
  const back = () => {
    flushSync(onBack);
    askRef.current?.focus();
  };
  const confirmCancel = () => {
    void onConfirm().then(() => askRef.current?.focus());
  };
  return (
    <div className="py-3 first:pt-1 last:pb-0">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <TargetChips targets={shownTargets(r)} />
          {r.kind === 'bypass' && r.extendBypass && <span className="block mt-1 text-[0.72rem] text-nb-gray-400">Bypass extension</span>}
          {r.kind === 'bypass' && r.tempDevice && <span className="block mt-1 text-[0.72rem] text-amber-600 dark:text-amber-400">Temporary device - deleted when the bypass expires</span>}
          {dropped > 0 && <span className="block mt-1 text-[0.72rem] text-nb-gray-400">{dropped} requested target{dropped === 1 ? ' was' : 's were'} not granted</span>}
        </div>
        <div className="shrink-0 flex items-center gap-1.5">
          <Badge variant={STATUS_VARIANT[r.status]}>{ucLabel(r.status)}</Badge>
          {r.status === 'pending' && !confirming && (
            <Button key="cancel-ask" ref={askRef} variant="secondary" size="xs" onClick={onAsk} disabled={busy} title="Cancel Request" aria-label="Cancel Request"
              className="h-8! w-8! px-0! py-0! hover:text-red-500!">
              <Ban size={15} />
            </Button>
          )}
        </div>
      </div>
      {r.reason && <div className="mt-1.5 text-[0.82rem] text-nb-gray-250 break-words">{r.reason}</div>}
      {r.status === 'denied' && r.decisionNote && <div className="mt-1 text-[0.78rem] text-red-500 break-words">Denied: {r.decisionNote}</div>}
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 text-[0.76rem] text-nb-gray-400">
        <span>{formatMaybeDate(r.createdAt)}</span>
        {duration !== '-' && <span>· {duration}{durationDiffers(r) ? ` (requested ${r.requestedMinutes} min)` : ''}</span>}
      </div>
      {confirming && (
        <Callout variant="warning" className="mt-3" icon={<AlertTriangle size={14} className="shrink-0 relative top-[3px]" />}>
          <div className="font-medium">Cancel Request</div>
          Withdraw this pending access request?
          <div className="mt-3 flex flex-wrap gap-2">
            <Button key="cancel-back" variant="secondary" size="xs" onClick={back} disabled={busy} autoFocus>Back</Button>
            <Button key="cancel-submit" variant="danger" size="xs" onClick={confirmCancel} disabled={busy}>Cancel Request</Button>
          </div>
        </Callout>
      )}
    </div>
  );
}

const ALL_STATUSES = 'all';
const STATUS_FILTER_OPTIONS = [
  { value: ALL_STATUSES, label: 'All Statuses' },
  ...REQUEST_STATUSES.map((s) => ({ value: s, label: ucLabel(s) })),
];

function SidePanel({ icon, title, description, busy = false, onClose, children }: {
  icon: ReactNode;
  title: string;
  description?: string;
  busy?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const returnFocus = useReturnFocusToOpener();
  return (
    <Modal open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <ModalPortal>
        <ModalOverlay className="md:py-0" style={{ scrollbarGutter: 'auto' }}>
          <DialogPrimitive.Content
            aria-describedby={undefined}
            onCloseAutoFocus={returnFocus}
            className="relative ml-auto flex h-dvh w-full flex-col border-l border-nb-gray-900 bg-white shadow-2xl focus:outline-none motion-safe:animate-slide-in-right sm:max-w-[440px] sm:rounded-l-2xl dark:bg-nb-gray"
          >
            <VisuallyHidden asChild>
              <DialogPrimitive.Title>{title}</DialogPrimitive.Title>
            </VisuallyHidden>
            <ModalHeader icon={icon} title={title} description={description} color="netbird" className="border-b border-nb-gray-900 px-6 pt-6 pb-5 pr-12" />
            <DialogPrimitive.Close
              aria-label="Close dialog"
              disabled={busy}
              className="absolute right-4 top-4 z-10 rounded-sm opacity-70 transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-neutral-950 focus:ring-offset-2 dark:ring-offset-neutral-950 dark:focus:ring-neutral-300"
            >
              <X className="h-4 w-4" />
            </DialogPrimitive.Close>
            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
          </DialogPrimitive.Content>
        </ModalOverlay>
      </ModalPortal>
    </Modal>
  );
}

function MyRequestsPanel({ requests, loading, onClose }: { requests: AccessRequest[]; loading: boolean; onClose: () => void }) {
  const { mutateAsync: cancelRequest, isPending: cancelling } = useCancelAccessRequest();
  const [status, setStatus] = useState(ALL_STATUSES);
  const [confirming, setConfirming] = useState<number | null>(null);
  const [cancelError, setCancelError] = useState('');
  const shown = status === ALL_STATUSES ? requests : requests.filter((r) => r.status === status);

  const pickStatus = (next: string) => {
    setConfirming(null);
    setStatus(next);
  };
  const ask = (id: number) => {
    setCancelError('');
    setConfirming(id);
  };
  const cancel = (id: number) => cancelRequest(id).then(
    () => { flushSync(() => setConfirming(null)); },
    (err: unknown) => { flushSync(() => { setConfirming(null); setCancelError((err as Error).message); }); },
  );

  return (
    <SidePanel icon={<History size={18} />} title="My Requests" description={loading ? undefined : `${requests.length} request${requests.length === 1 ? '' : 's'}`} busy={cancelling} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <div className="w-full sm:w-48">
          <SelectDropdown value={status} onChange={pickStatus} options={STATUS_FILTER_OPTIONS} showSearch />
        </div>
        {cancelError && (
          <div role="alert">
            <Callout variant="error">
              <div className="font-medium">Failed to Cancel the Request</div>
              {cancelError}
            </Callout>
          </div>
        )}
        {loading ? <FlowLoading /> : !requests.length ? (
          <div className="py-4 text-center text-sm text-nb-gray-400">You haven&apos;t requested access yet.</div>
        ) : !shown.length ? (
          <div className="py-4 text-center text-sm text-nb-gray-400">No requests with this status.</div>
        ) : (
          <div className="divide-y divide-nb-gray-900">
            {shown.map((r) => (
              <RequestItem
                key={r.id}
                request={r}
                confirming={confirming === r.id && r.status === 'pending'}
                busy={cancelling}
                onAsk={() => ask(r.id)}
                onBack={() => setConfirming(null)}
                onConfirm={() => cancel(r.id)}
              />
            ))}
          </div>
        )}
      </div>
    </SidePanel>
  );
}

function BypassModal({ peer, onClose }: { peer: Peer; onClose: () => void }) {
  const create = useCreateAccessRequest();
  const isExtension = !!peer.force_approved;
  const [reason, setReason] = useState('');
  const [duration, setDuration] = useState<DurationState>(DEFAULT_DURATION);
  const [tempDevice, setTempDevice] = useState(false);
  const [error, setError] = useState('');
  const returnFocus = useReturnFocusToOpener();
  const busy = create.isPending;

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
    <Modal open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <ModalContent maxWidthClass="max-w-[560px]" onCloseAutoFocus={returnFocus}>
        <ModalHeader
          icon={<MonitorSmartphone size={18} />}
          title={isExtension ? 'Request Bypass Extension' : 'Request Device Bypass'}
          description={`${peerLabel(peer)} · ${peer.ip}`}
          color="netbird"
        />
        <div className="flex min-w-0 flex-col gap-4 px-8 pb-6">
          {isExtension ? (
            <p className="text-sm text-nb-gray-300">
              This device&apos;s bypass ends {peer.bypass_expires_at ? <b>{formatMaybeDate(peer.bypass_expires_at)}</b> : 'soon'}.
              An approver will review your request; if approved, the bypass gets a <b>new duration</b> starting from the approval.
            </p>
          ) : (
            <p className="text-sm text-nb-gray-300">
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
          <FlowField label="For How Long?" hint="Your proposed duration - the approver can adjust it on approval.">
            <DurationChoices value={duration} onChange={setDuration} />
          </FlowField>
          <FlowField label="Reason" hint={isExtension ? 'Explain why more time is needed - it helps the approver decide.' : 'Explain why the bypass is needed - it helps the approver decide.'}>
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} placeholder="e.g. AV agent is being reinstalled, need access for today's deployment..." className={FLOW_TEXTAREA} />
          </FlowField>
          {!isExtension && (
            <label className="flex cursor-pointer select-none items-start gap-2.5">
              <Checkbox checked={tempDevice} onCheckedChange={(checked) => setTempDevice(checked === true)} className="mt-0.5" />
              <span className="text-sm text-nb-gray-200">
                Temporary Device
                <span className="mt-0.5 block text-[0.8rem] text-nb-gray-400">
                  The device will be <b>deleted automatically</b> from NetBird when the approved bypass period ends
                  (it will have to re-enroll to come back).
                </span>
              </span>
            </label>
          )}
          {error && <div className="text-sm text-red-500">{error}</div>}
        </div>
        <ModalFooter className="items-center">
          <div className="flex w-full justify-end gap-3">
            <ModalClose asChild>
              <Button variant="secondary" size="xs" disabled={busy}>Cancel</Button>
            </ModalClose>
            <Button variant="primary" size="xs" onClick={submit} disabled={busy || !reason.trim()}>{busy ? 'Submitting...' : 'Submit Request'}</Button>
          </div>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

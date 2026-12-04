import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, KeyRound } from 'lucide-react';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import Paragraph from '@nb/components/Paragraph';
import { usePortalElement } from '@nb/hooks/usePortalElement';
import { BypassRequestModal } from '@/components/request-access/BypassRequestModal';
import { BlockedDevicesSection, BypassedDevicesSection } from '@/components/request-access/DeviceSections';
import { MyRequestsTable } from '@/components/request-access/MyRequestsTable';
import { RequestAccessModal } from '@/components/request-access/RequestAccessModal';
import { useConfirm } from '@/contexts/ConfirmContext';
import { useViewer } from '@/contexts/ViewerContext';
import { useCancelAccessRequest, useNetbirdRefresh, useRevokeBypass } from '@/lib/mutations';
import { useMyAccessRequests, usePeers } from '@/lib/queries';
import { hasPendingBypass, ownDevices, peerLabel, presetTargetFromParams, splitBlockedDevices } from '@/lib/requestAccess';
import type { AccessRequest, GrantTarget, Peer } from '@/lib/types';

const OUTCOME_VISIBLE_MS = 5000;

export default function RequestAccessPage() {
  const confirm = useConfirm();
  const { viewer, restricted, can } = useViewer();
  const { data: requests, isLoading } = useMyAccessRequests();
  const peers = usePeers().data;
  const { mutateAsync: cancelRequest } = useCancelAccessRequest();
  const revokeBypass = useRevokeBypass();
  const { mutate: refreshNetbird } = useNetbirdRefresh();
  const { ref: headingRef, portalTarget } = usePortalElement<HTMLHeadingElement>();

  const [searchParams, setSearchParams] = useSearchParams();
  const [presetTarget] = useState(() => presetTargetFromParams(searchParams));
  const [modalOpen, setModalOpen] = useState(presetTarget !== null);
  const [initialTargets, setInitialTargets] = useState<GrantTarget[]>(presetTarget ? [presetTarget] : []);
  const [outcome, setOutcome] = useState('');
  const [bypassFor, setBypassFor] = useState<Peer | null>(null);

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

  const openRequestModal = () => {
    setInitialTargets([]);
    setModalOpen(true);
  };

  const myDevices = useMemo(
    () => ownDevices(peers || [], viewer.email, !restricted || can('peers.all') || can('networks.manage')),
    [peers, viewer.email, restricted, can],
  );
  const blocked = useMemo(() => splitBlockedDevices(myDevices), [myDevices]);
  const bypassed = useMemo(() => myDevices.filter((p) => p.force_approved), [myDevices]);
  const isBypassRequested = (peerId: string) => hasPendingBypass(requests || [], peerId);

  const onCancel = useCallback(async (r: AccessRequest) => {
    const ok = await confirm({ title: 'Cancel Request', message: 'Withdraw this pending access request?', confirmText: 'Cancel Request' });
    if (ok) await cancelRequest(r.id);
  }, [confirm, cancelRequest]);

  const onRevokeBypass = async (p: Peer) => {
    const ok = await confirm({
      title: 'Revoke Bypass',
      message: `Remove the compliance bypass from "${peerLabel(p)}"? The device will be blocked again until it passes the compliance checks.`,
      confirmText: 'Revoke Bypass',
    });
    if (!ok) return;
    try {
      await revokeBypass.mutateAsync(p.id);
    } catch (e) {
      await confirm({ title: 'Failed to Remove the Bypass', message: (e as Error).message, confirmText: 'OK', danger: false });
    }
  };

  const requestButton = (
    <Button variant="primary" onClick={openRequestModal} data-testid="request-access-open">
      <KeyRound size={16} />
      Request Access
    </Button>
  );

  return (
    <>
      <div className="p-default py-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <h1>Request Access</h1>
          <Paragraph>Ask for temporary access to a resource, network or access profile. An admin approves it, and it auto-expires.</Paragraph>
        </div>
        <div className="flex flex-wrap gap-3">{requestButton}</div>
      </div>

      {(outcome || blocked.recent.length + blocked.stale.length > 0 || bypassed.length > 0) && (
        <div className="p-default pb-2 flex flex-col gap-6">
          {outcome && (
            <Callout
              variant="success"
              icon={<CheckCircle2 size={14} className="shrink-0 relative top-[3px]" />}
              data-testid="request-access-outcome"
            >
              {outcome}
            </Callout>
          )}
          {blocked.recent.length + blocked.stale.length > 0 && (
            <BlockedDevicesSection
              recent={blocked.recent}
              stale={blocked.stale}
              isRequested={isBypassRequested}
              onRequestBypass={setBypassFor}
            />
          )}
          {bypassed.length > 0 && (
            <BypassedDevicesSection
              devices={bypassed}
              isRequested={isBypassRequested}
              onRequestExtension={setBypassFor}
              onRevoke={onRevokeBypass}
              revoking={revokeBypass.isPending}
            />
          )}
        </div>
      )}

      <div className="p-default pt-8">
        <h2 ref={headingRef}>My Requests</h2>
      </div>
      <MyRequestsTable
        requests={requests}
        isLoading={isLoading}
        headingTarget={portalTarget}
        onCancel={onCancel}
        requestButton={requestButton}
      />

      <RequestAccessModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        initialTargets={initialTargets}
        onSubmitted={(message) => {
          setModalOpen(false);
          setOutcome(message);
        }}
      />
      <BypassRequestModal peer={bypassFor} onClose={() => setBypassFor(null)} />
    </>
  );
}

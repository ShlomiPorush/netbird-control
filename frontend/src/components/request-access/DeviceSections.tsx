import { useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, History, MonitorCog, MonitorSmartphone } from 'lucide-react';
import Badge from '@nb/components/Badge';
import Button from '@nb/components/Button';
import { cn } from '@nb/utils/helpers';
import { formatMaybeDate } from '@/lib/logfmt';
import { peerLabel } from '@/lib/requestAccess';
import type { Peer } from '@/lib/types';

function DeviceSection({ tone, icon, title, description, children, testId }: {
  tone: 'warning' | 'success';
  icon: ReactNode;
  title: string;
  description: string;
  children: ReactNode;
  testId: string;
}) {
  return (
    <section
      className={cn(
        'rounded-lg border p-5 flex flex-col gap-4 min-w-0',
        tone === 'warning' ? 'border-yellow-500/30 bg-yellow-500/5' : 'border-green-500/30 bg-green-500/5',
      )}
      data-testid={testId}
    >
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-sm font-medium text-nb-gray-100 my-0">{icon}{title}</h2>
        <div className="mt-1 text-xs text-nb-gray-400 leading-snug">{description}</div>
      </div>
      {children}
    </section>
  );
}

function DeviceRow({ children, testId }: { children: ReactNode; testId: string }) {
  return (
    <div className="rounded-md border border-nb-gray-900 bg-nb-gray-930/40 px-3.5 py-3 min-w-0" data-testid={testId}>
      {children}
    </div>
  );
}

function DeviceName({ peer, leading }: { peer: Peer; leading: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-1 basis-48 items-start gap-3">
      {leading}
      <div className="min-w-0">
        <div className="text-sm font-medium text-nb-gray-100 truncate">{peerLabel(peer)}</div>
        <div className="font-mono text-xs text-nb-gray-400 truncate">{peer.ip}</div>
      </div>
    </div>
  );
}

function BlockedDeviceRow({ peer, requested, onRequestBypass }: { peer: Peer; requested: boolean; onRequestBypass: (p: Peer) => void }) {
  const leading = (
    <span
      className={cn('mt-1.5 h-2 w-2 rounded-full shrink-0', peer.connected ? 'bg-green-500' : 'bg-nb-gray-500')}
      title={peer.connected ? 'Connected' : 'Disconnected'}
    />
  );
  return (
    <DeviceRow testId="blocked-device">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <DeviceName peer={peer} leading={leading} />
        {requested
          ? <Badge variant="netbird">Requested</Badge>
          : <Button variant="secondary" size="xs" className="shrink-0" onClick={() => onRequestBypass(peer)}>Request Bypass</Button>}
      </div>
      {peer.disapproval_reason && (
        <div
          className="mt-2 inline-flex max-w-full items-start gap-1.5 rounded-md border border-yellow-500/30 bg-yellow-500/10 px-2 py-1 text-xs font-medium text-yellow-700 dark:text-yellow-400"
          title={peer.disapproval_reason}
        >
          <AlertTriangle size={11} className="shrink-0 mt-0.5" />
          <span className="min-w-0 break-words">Blocked: {peer.disapproval_reason}</span>
        </div>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-nb-gray-400 min-w-0">
        {(peer.os || peer.version) && (
          <span className="inline-flex min-w-0 items-center gap-1.5"><MonitorCog size={12} className="shrink-0" /><span className="truncate">{[peer.os, peer.version].filter(Boolean).join(' · ')}</span></span>
        )}
        {peer.hostname && peer.hostname !== peer.name && (
          <span className="inline-flex min-w-0 items-center gap-1.5"><MonitorSmartphone size={12} className="shrink-0" /><span className="truncate">{peer.hostname}</span></span>
        )}
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <History size={12} className="shrink-0" />
          <span className="truncate">{peer.connected ? 'Connected now' : `Seen ${formatMaybeDate(peer.last_seen)}`}</span>
        </span>
      </div>
    </DeviceRow>
  );
}

export function BlockedDevicesSection({ recent, stale, isRequested, onRequestBypass }: {
  recent: Peer[];
  stale: Peer[];
  isRequested: (peerId: string) => boolean;
  onRequestBypass: (p: Peer) => void;
}) {
  const [showStale, setShowStale] = useState(false);
  const row = (p: Peer) => <BlockedDeviceRow key={p.id} peer={p} requested={isRequested(p.id)} onRequestBypass={onRequestBypass} />;
  return (
    <DeviceSection
      tone="warning"
      icon={<AlertTriangle size={15} className="shrink-0 text-yellow-500" />}
      title="Devices Needing Approval"
      description="These devices failed compliance checks and can't connect. You can ask an approver to bypass them."
      testId="blocked-devices"
    >
      {recent.length > 0 && <div className="flex flex-col gap-2">{recent.map(row)}</div>}
      {stale.length > 0 && (
        <div>
          <button
            type="button"
            onClick={() => setShowStale((v) => !v)}
            aria-expanded={showStale}
            className="inline-flex items-center gap-1.5 text-left text-[0.8rem] text-nb-gray-400 hover:text-nb-gray-200 transition-colors"
            data-testid="blocked-stale-toggle"
          >
            {showStale ? <ChevronUp size={13} className="shrink-0" /> : <ChevronDown size={13} className="shrink-0" />}
            {stale.length} blocked device{stale.length === 1 ? '' : 's'} with no recent connection attempt
          </button>
          {showStale
            ? <div className="mt-2 flex flex-col gap-2">{stale.map(row)}</div>
            : <div className="mt-1 text-xs text-nb-gray-400">Probably powered off or unused - a device moves back up here the moment it tries to connect.</div>}
        </div>
      )}
    </DeviceSection>
  );
}

export function BypassedDevicesSection({ devices, isRequested, onRequestExtension, onRevoke, revoking }: {
  devices: Peer[];
  isRequested: (peerId: string) => boolean;
  onRequestExtension: (p: Peer) => void;
  onRevoke: (p: Peer) => void;
  revoking: boolean;
}) {
  return (
    <DeviceSection
      tone="success"
      icon={<CheckCircle2 size={15} className="shrink-0 text-green-500" />}
      title="Bypassed Devices"
      description="These devices have an active compliance bypass. Remove it when it's no longer needed - the device will be blocked again until it passes the checks."
      testId="bypassed-devices"
    >
      <div className="flex flex-col gap-2">
        {devices.map((p) => (
          <DeviceRow key={p.id} testId="bypassed-device">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <DeviceName peer={p} leading={<MonitorSmartphone size={15} className="mt-0.5 shrink-0 text-nb-gray-400" />} />
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="green">Bypassed</Badge>
                {p.bypass_expires_at && (isRequested(p.id)
                  ? <Badge variant="gray">Extension Pending</Badge>
                  : <Button variant="secondary" size="xs" onClick={() => onRequestExtension(p)}>Request Extension</Button>)}
                <Button variant="secondary" size="xs" onClick={() => onRevoke(p)} disabled={revoking}>Revoke Bypass</Button>
              </div>
            </div>
            {p.bypass_temp_device && p.bypass_expires_at && (
              <div className="mt-2 text-xs text-yellow-700 dark:text-yellow-400">Temporary device - deleted automatically on {formatMaybeDate(p.bypass_expires_at)}</div>
            )}
            {!p.bypass_temp_device && p.bypass_expires_at && (
              <div className="mt-2 text-xs text-nb-gray-400">Bypass ends {formatMaybeDate(p.bypass_expires_at)}</div>
            )}
          </DeviceRow>
        ))}
      </div>
    </DeviceSection>
  );
}

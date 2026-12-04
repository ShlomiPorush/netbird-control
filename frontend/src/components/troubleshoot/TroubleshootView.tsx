import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronDown, ChevronUp, Download, Globe, History, MonitorSmartphone, Play, Route, X } from 'lucide-react';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import HelpText from '@nb/components/HelpText';
import { linkVariants } from '@nb/components/InlineLink';
import { SelectDropdown, type SelectOption } from '@nb/components/select/SelectDropdown';
import { cn } from '@nb/utils/helpers';
import { SmallBadge } from '@/components/access/AccessCells';
import { FormField, TargetSearchField } from '@/components/access/AccessFormParts';
import { AddResourceModal } from '@/components/networks/AddResourceModal';
import { useViewer } from '@/contexts/ViewerContext';
import { api, getTenantMode } from '@/lib/api';
import { formatTimestamp } from '@/lib/logfmt';
import { useDismissNbNotice, useNetbirdRefresh } from '@/lib/mutations';
import { useDiagNotices, useDiagnosticsInfo, useIngestionHealth, useNetworks, usePeers } from '@/lib/queries';
import {
  DEFAULT_HOSTS, NETBIRD_STUN_PORTS, addressWithoutPort, allChecks, browserChecks, deviceOptions, diagKey, isWindowsOs, markStepDone,
  matchSummary, preselectedPeer, problemRows, requestLinkFor, runSteps, stunCheck, verdictFor, type Step,
} from '@/lib/troubleshootView';
import type { DeviceDiagnosis, DiagCheck, GrantTarget, TargetDiagnosis } from '@/lib/types';
import { httpsProbe, stunProbe } from './probes';
import { CheckRow, CloudStatusNotice, DetailSection, KnownIssues, RunProgress, VerdictCallout } from './TroubleshootParts';

function ChosenTarget({ name, mono, tag, clearTitle, onClear }: {
  name: string;
  mono?: boolean;
  tag?: string;
  clearTitle: string;
  onClear: () => void;
}) {
  return (
    <div className="flex items-center gap-2 rounded-md border border-nb-gray-700 bg-nb-gray-900 px-3 py-2 min-h-[42px]">
      <span className={cn('text-sm truncate text-nb-gray-100', mono && 'font-mono')}>{name}</span>
      {tag && <span className="text-[0.66rem] uppercase text-nb-gray-400 whitespace-nowrap">{tag}</span>}
      <button type="button" onClick={onClear} title={clearTitle} aria-label={clearTitle} className="ml-auto -m-1 p-1 text-nb-gray-400 hover:text-nb-gray-200">
        <X size={15} />
      </button>
    </div>
  );
}

export function TroubleshootView() {
  const [params] = useSearchParams();
  const inTenant = !!getTenantMode();
  const peers = usePeers(true, true).data || [];
  const info = useDiagnosticsInfo().data;
  const notices = useDiagNotices().data?.notices || [];
  const { viewer, isAdmin, tenantAdmin } = useViewer();
  const ingestionProblems = useIngestionHealth(tenantAdmin).data?.problems || [];
  const dismissNotice = useDismissNbNotice();

  const refresh = useNetbirdRefresh();
  useEffect(() => {
    refresh.mutate();
  }, []);

  const [peerId, setPeerId] = useState('');
  const isWindowsDevice = isWindowsOs(peers.find((p) => p.id === peerId)?.os);
  const [addr, setAddr] = useState('');
  const [target, setTarget] = useState<GrantTarget | null>(null);
  const [running, setRunning] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [steps, setSteps] = useState<Step[] | null>(null);
  const [checksFromBrowser, setChecksFromBrowser] = useState<DiagCheck[] | null>(null);
  const [device, setDevice] = useState<DeviceDiagnosis | null>(null);
  const [targetDiag, setTargetDiag] = useState<TargetDiagnosis | null>(null);
  const [error, setError] = useState('');

  const [checkedKey, setCheckedKey] = useState('');
  const [noAdd, setNoAdd] = useState(false);
  const [adding, setAdding] = useState<{ address: string; key: string } | null>(null);
  const [rechecking, setRechecking] = useState(false);
  const seq = useRef(0);
  const [shownRun, setShownRun] = useState(-1);
  useEffect(() => { seq.current += 1; }, [peerId, addr]);
  const addable = !!targetDiag?.coverage?.addable && !noAdd && !!addr.trim() && checkedKey === diagKey(peerId, addr) && shownRun === seq.current;
  const editable = useNetworks(addable);
  const addNets = (editable.data || []).filter((n) => n.canEdit);
  const addShown = addable && addNets.length > 0;

  const recheckCoverage = async (key: string) => {
    if (key !== diagKey(peerId, addr)) return;
    const id = ++seq.current;
    setRechecking(true);
    try {
      const tgt = await api.get<TargetDiagnosis>('/api/diagnostics/address', { peer_id: peerId, address: addr.trim() });
      if (id === seq.current) { setTargetDiag(tgt); setShownRun(id); }
    } catch {
      return;
    } finally {
      setRechecking(false);
    }
  };

  useEffect(() => {
    if (peerId) return;
    const pick = preselectedPeer(params.get('peer'), peers, info?.matches);
    if (pick) setPeerId(pick);
  }, [params, peers, info, peerId]);

  const deviceChoices = useMemo<SelectOption[]>(() => deviceOptions(peers, viewer).map((o) => ({
    value: o.value,
    label: o.label,
    group: o.group,
    searchValue: `${o.label} ${o.subtitle || ''}`,
    renderItem: () => (
      <span className="flex flex-col min-w-0 text-left">
        <span className="text-sm text-nb-gray-200 truncate">{o.label}</span>
        {o.subtitle && <span className="text-xs text-nb-gray-400 truncate">{o.subtitle}</span>}
      </span>
    ),
  })), [peers, viewer]);

  const run = async () => {
    if (!peerId || running) return;
    setRunning(true);
    setError('');
    setShowDetails(false);
    setChecksFromBrowser(null);
    setDevice(null);
    setTargetDiag(null);
    const hosts = info?.hosts || DEFAULT_HOSTS;
    const peerName = peers.find((p) => p.id === peerId)?.name || 'device';
    const freeAddr = addr.trim();
    const tgtLabel = target?.name || freeAddr;
    const runKey = diagKey(peerId, freeAddr);
    const id = ++seq.current;
    setCheckedKey('');
    setNoAdd(false);

    setSteps(runSteps(peerName, hosts, tgtLabel));
    const tick = (key: string) => setSteps((s) => s && markStepDone(s, key));
    const track = <T,>(key: string, p: Promise<T>): Promise<T> => p.finally(() => tick(key));

    try {
      const [mgmt, signal, stunNb, stunRef, dev, tgt] = await Promise.all([
        track('mgmt', httpsProbe(hosts.management)),
        track('signal', httpsProbe(hosts.signal)),
        track('stun', Promise.all(NETBIRD_STUN_PORTS.map((p) => stunProbe(hosts.stun, p).then((r) => ({ ...r, port: p }))))),
        stunProbe('stun.l.google.com', 19302),
        track('device', api.get<DeviceDiagnosis>('/api/diagnostics/device', { peer_id: peerId })),
        freeAddr
          ? track('tgt', api.get<TargetDiagnosis>('/api/diagnostics/address', { peer_id: peerId, address: freeAddr }))
          : target
            ? track('tgt', api.get<TargetDiagnosis>('/api/diagnostics/target', { peer_id: peerId, type: target.type, id: target.id }))
            : Promise.resolve(null),
      ]);
      setChecksFromBrowser(browserChecks(hosts, mgmt, signal, stunCheck(stunNb, stunRef, hosts.stun)));
      setDevice(dev);
      setTargetDiag(tgt);
      setCheckedKey(freeAddr ? runKey : '');
      if (id === seq.current) setShownRun(id);
    } catch (e) {
      setError((e as Error).message || 'Diagnostics failed');
    } finally {
      setRunning(false);
      setSteps(null);
    }
  };

  const requestLink = useMemo(() => requestLinkFor(target, targetDiag), [target, targetDiag]);
  const checks = useMemo(() => allChecks(device, checksFromBrowser, targetDiag), [device, checksFromBrowser, targetDiag]);
  const ran = checksFromBrowser !== null || device !== null;
  const verdict = useMemo(
    () => (ran ? verdictFor({ checks, loginExpired: !!device?.peer.login_expired, requestLink, canAddResource: addShown }) : null),
    [ran, checks, device, requestLink, addShown],
  );
  const problems = useMemo(() => problemRows(checks), [checks]);
  const match = matchSummary(info);

  return (
    <div className="p-default pb-10 flex flex-col gap-4 max-w-3xl min-w-0">
      <CloudStatusNotice />
      <KnownIssues
        problems={ingestionProblems}
        notices={notices}
        canDismiss={isAdmin}
        dismissing={dismissNotice.isPending}
        onDismiss={(id) => dismissNotice.mutate(id)}
      />

      <div className="rounded-md border border-nb-gray-900 bg-nb-gray-940 p-5 flex flex-col gap-4 min-w-0" data-testid="troubleshoot-form">
        <div className="grid gap-4 md:grid-cols-2">
          <FormField label="Device">
            <SelectDropdown
              value={peerId}
              onChange={setPeerId}
              options={deviceChoices}
              showSearch
              placeholder="Select a device…"
              searchPlaceholder="Search..."
              data-testid="troubleshoot-device"
            />
            {match && (
              <span className="mt-1.5 text-xs text-nb-gray-400" data-testid="troubleshoot-ip-match">
                This browser&apos;s IP ({match.ip}) matches{' '}
                {match.shown.map((m, i) => (
                  <span key={m.id}>
                    {i > 0 && ', '}
                    <button type="button" className={linkVariants({ variant: 'default' })} onClick={() => setPeerId(m.id)}>{m.name}</button>
                  </span>
                ))}
                {match.more > 0 ? ` +${match.more} more` : ''}
              </span>
            )}
          </FormField>
          <FormField label="What Can't You Reach? (Optional)">
            {target ? (
              <ChosenTarget name={target.name} clearTitle="Clear target" onClear={() => setTarget(null)} />
            ) : addr ? (
              <ChosenTarget name={addr} mono tag="Address" clearTitle="Clear address" onClear={() => setAddr('')} />
            ) : (
              <TargetSearchField
                chosen={[]}
                onPick={setTarget}
                types={['resource', 'network']}
                onEnterFree={(t) => { setAddr(t); setTarget(null); }}
                placeholder="Search - or type an IP / address and press Enter"
              />
            )}
          </FormField>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <Button variant="primary" size="sm" onClick={run} disabled={!peerId || running} data-testid="troubleshoot-run">
            <Play size={14} className={cn(running && 'animate-pulse')} />
            {running ? 'Running Checks…' : 'Run Diagnostics'}
          </Button>
          {isWindowsDevice && (
            <div className="flex min-w-0 flex-1 flex-col gap-1 basis-64">
              <a href="/api/diagnostics/script" download className={cn(linkVariants({ variant: 'default' }), 'text-sm self-start')}>
                <Download size={14} /> Download Diagnostics Script
              </a>
              <HelpText margin={false}>
                A Windows script that runs ON the device and covers what a browser cannot: client service, tunnel adapter, firewall, MTU and the client log.
              </HelpText>
            </div>
          )}
        </div>
        {error && <Callout variant="error" data-testid="troubleshoot-error">{error}</Callout>}
      </div>

      {running && steps && <RunProgress steps={steps} />}

      {verdict && (
        <VerdictCallout
          verdict={verdict}
          showButton={!inTenant}
          canAdd={addShown}
          rechecking={rechecking}
          onAdd={() => setAdding({ address: addressWithoutPort(addr), key: diagKey(peerId, addr) })}
          problems={problems}
        />
      )}

      {ran && (
        <button
          type="button"
          onClick={() => setShowDetails((v) => !v)}
          aria-expanded={showDetails}
          className="self-start inline-flex items-center gap-1.5 text-sm text-nb-gray-400 hover:text-nb-gray-200 transition-colors"
          data-testid="troubleshoot-details-toggle"
        >
          {showDetails ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          {showDetails ? 'Hide Technical Details' : 'Show Technical Details'}
        </button>
      )}

      {showDetails && device && (
        <DetailSection icon={<MonitorSmartphone size={15} />} title={`Device - ${device.peer.name} (Server View)`} testId="troubleshoot-device-checks">
          {device.checks.map((c) => <CheckRow key={c.key} c={c} />)}
        </DetailSection>
      )}

      {showDetails && checksFromBrowser && (
        <DetailSection icon={<Globe size={15} />} title="Your Network (Checked From This Browser)" testId="troubleshoot-browser-checks">
          {checksFromBrowser.map((c) => <CheckRow key={c.key} c={c} />)}
          <HelpText margin={false} className="mt-2">
            These probes ran from the browser you are using right now - they test THIS network, which may differ from the device&apos;s network.
          </HelpText>
        </DetailSection>
      )}

      {showDetails && targetDiag && (
        <DetailSection icon={<Route size={15} />} title={`Access Path${targetDiag.target ? ` - ${targetDiag.target.name}` : ''}`} testId="troubleshoot-path-checks">
          {targetDiag.findings.map((c) => <CheckRow key={c.key + c.label} c={c} />)}
        </DetailSection>
      )}

      {adding && (
        <AddResourceModal
          networks={addNets.map((n) => ({ id: String(n.id), name: n.name || String(n.id) }))}
          address={adding.address}
          onCreated={() => { setNoAdd(true); void recheckCoverage(adding.key); }}
          onUncertain={() => setNoAdd(true)}
          onClose={() => setAdding(null)}
        />
      )}

      {showDetails && device && device.recentEvents.length > 0 && (
        <DetailSection icon={<History size={15} />} title="Recent NetBird Events For This Device" testId="troubleshoot-events">
          {device.recentEvents.map((e, i) => (
            <div key={i} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-1.5 border-b border-nb-gray-900 last:border-0">
              <span className="text-xs text-nb-gray-400 whitespace-nowrap">{formatTimestamp(e.timestamp)}</span>
              <SmallBadge variant="gray">{e.message}</SmallBadge>
            </div>
          ))}
        </DetailSection>
      )}
    </div>
  );
}

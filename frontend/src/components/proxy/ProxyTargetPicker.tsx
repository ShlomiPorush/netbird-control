import { useState, type ReactNode } from 'react';
import { ChevronsUpDown, Container, Globe, Monitor, Network as NetworkIcon, RefreshCw, SearchIcon, Server, Share2, Workflow, X as XIcon } from 'lucide-react';
import { FaApple, FaWindows } from 'react-icons/fa6';
import { FcAndroidOs, FcLinux } from 'react-icons/fc';
import { Popover, PopoverContent, PopoverTrigger } from '@nb/components/Popover';
import { cn } from '@/lib/cn';
import type { TargetPick } from '@/lib/proxyEditor';
import type { Network, ProxyCluster, ProxyTargetOptions } from '@/lib/types';

export interface ListState {
  loading: boolean;
  failed: boolean;
  retry: () => void;
}

function PeerOsIcon({ os }: { os: string }) {
  const o = (os || '').toLowerCase();
  const win = o.includes('windows');
  const mac = o.includes('darwin') || o.includes('mac') || o.includes('ios') || o.includes('iphone') || o.includes('ipad');
  const icon = win ? <FaWindows className="text-nb-gray-600 dark:text-white text-base" />
    : mac ? <FaApple className="text-nb-gray-600 dark:text-white text-base" />
      : o.includes('android') ? <FcAndroidOs className="text-nb-gray-600 dark:text-white text-2xl brightness-200" />
        : <FcLinux className="text-nb-gray-600 dark:text-white text-2xl brightness-150" />;
  return (
    <span className={cn('flex h-4 w-4 shrink-0 items-center justify-center grayscale contrast-40', win && 'p-[2.5px]', mac && 'p-[2.7px]')}>
      {icon}
    </span>
  );
}

function RadioCircle({ selected }: { selected: boolean }) {
  return (
    <span className={cn('relative h-5 w-5 shrink-0 rounded-full border',
      selected ? 'bg-netbird border-netbird' : 'bg-white dark:bg-nb-gray-950 border-neutral-300 dark:border-nb-gray-900')}>
      {selected && <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-2 w-2 rounded-full bg-white" />}
    </span>
  );
}

const CHIP = 'inline-flex items-center h-7 gap-2 rounded-md border border-nb-gray-200 dark:border-nb-gray-800/50 bg-nb-gray-100 dark:bg-nb-gray-900 px-2 text-[0.78rem] text-nb-gray-700 dark:text-nb-gray-300 min-w-0';
const TRIGGER = 'min-h-[46px] w-full flex items-center justify-between gap-2 rounded-md border border-neutral-200 dark:border-nb-gray-700 bg-white dark:bg-nb-gray-900/40 px-3 py-2 text-sm cursor-pointer dark:hover:bg-nb-gray-900/50 transition-all text-left';
const PANEL = 'w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)] p-0 px-0 py-0';

function PanelSearch({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative border-b border-neutral-200 dark:border-nb-gray-800">
      <SearchIcon size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-nb-gray-400" />
      <input autoFocus value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
        className="min-h-[42px] w-full bg-transparent pl-10 pr-3 text-sm outline-none placeholder:text-neutral-500 dark:placeholder:text-nb-gray-400" />
    </div>
  );
}

function EmptyLine({ children }: { children: ReactNode }) {
  return <div className="px-4 py-5 text-center text-xs text-nb-gray-500 max-w-sm mx-auto">{children}</div>;
}

function LoadFailed({ what, retry }: { what: string; retry: () => void }) {
  return (
    <div className="px-4 py-5 flex flex-col items-center gap-2 text-center text-xs text-nb-gray-500" data-testid="picker-load-failed">
      <span>{what} couldn&apos;t be loaded.</span>
      <button type="button" onClick={retry}
        className="inline-flex items-center gap-1.5 rounded-md border border-nb-gray-200 dark:border-nb-gray-800 px-2.5 py-1 text-nb-gray-700 dark:text-nb-gray-300 hover:text-netbird">
        <RefreshCw size={12} /> Retry
      </button>
    </div>
  );
}

type PickerTab = 'peers' | 'resources' | 'clusters' | 'containers';

export function ProxyTargetPicker({ value, onChange, clusters, options, state }: {
  value: TargetPick | null;
  onChange: (v: TargetPick | null) => void;
  clusters: ProxyCluster[];
  options: ProxyTargetOptions | undefined;
  state: ListState;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<PickerTab>('peers');
  const [search, setSearch] = useState('');

  const q = search.toLowerCase().trim();
  const peersFailed = state.failed || (!!options && !options.peersLoaded);
  const resourcesFailed = state.failed || (!!options && !options.resourcesLoaded);
  const peers = (options?.peers || []).filter((p) => !q || p.name.toLowerCase().includes(q) || p.ip.includes(q));
  const resources = (options?.resources || []).filter((r) => !q || r.name.toLowerCase().includes(q) || r.address.toLowerCase().includes(q) || r.network.toLowerCase().includes(q));
  const clusterRows = clusters.filter((c) => !q || c.address.toLowerCase().includes(q));

  const pick = (v: TargetPick) => { onChange(v); setOpen(false); };
  const isSel = (v: TargetPick) => !!value && value.kind === v.kind && (v.kind === 'cluster' ? value.refLabel === v.refLabel : value.refId === v.refId);
  const kindIcon = value?.kind === 'peer' ? <PeerOsIcon os={value.os || ''} />
    : value?.kind === 'resource' ? <Share2 size={12} />
      : value?.kind === 'container' ? <Container size={12} />
        : <Server size={12} />;

  const tabBtn = (k: PickerTab, icon: ReactNode, label: string) => (
    <button type="button" onClick={() => setTab(k)} data-testid={`picker-tab-${k}`}
      className={cn('inline-flex items-center gap-1.5 px-3 py-2 text-[0.82rem] font-medium border-b-2 transition-colors whitespace-nowrap',
        tab === k ? 'text-netbird border-netbird' : 'text-nb-gray-500 border-transparent hover:text-nb-gray-700 dark:hover:text-nb-gray-300')}>
      {icon} {label}
    </button>
  );

  const itemRow = (key: string, icon: ReactNode, name: string, right: string, v: TargetPick) => (
    <button key={key} type="button" onClick={() => pick(v)} data-testid="picker-row"
      className="flex items-center justify-between gap-3 w-full px-2 py-[7px] rounded-md text-left hover:bg-nb-gray-100 dark:hover:bg-nb-gray-800/20 transition-colors">
      <span className={CHIP}>
        {icon}
        <span className="truncate max-w-[270px]">{name}</span>
      </span>
      <span className="inline-flex items-center gap-2 shrink-0 text-sm font-medium text-neutral-500 dark:text-nb-gray-300 min-w-0">
        <span className="truncate max-w-[140px]">{right}</span>
        <RadioCircle selected={isSel(v)} />
      </span>
    </button>
  );

  return (
    <Popover open={open} onOpenChange={(next) => { setOpen(next); if (!next) setSearch(''); }}>
      <PopoverTrigger asChild>
        <div role="button" tabIndex={0} className={TRIGGER} data-testid="target-picker">
          {value ? (
            <span className={CHIP} onClick={(e) => e.stopPropagation()}>
              {kindIcon}
              <span className="truncate max-w-[260px]">{value.refLabel}</span>
              <button type="button" aria-label="Clear" className="text-nb-gray-400 hover:text-red-500" onClick={() => onChange(null)}><XIcon size={12} /></button>
            </span>
          ) : (
            <span className="text-neutral-500 dark:text-nb-gray-400/70">{clusters.length ? 'Select a peer, resource, proxy cluster or container...' : 'Select a peer, resource or container...'}</span>
          )}
          <ChevronsUpDown size={16} className="shrink-0 text-nb-gray-400" />
        </div>
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={6} className={PANEL}>
        {tab !== 'containers' && (
          <PanelSearch value={search} onChange={setSearch}
            placeholder={tab === 'peers' ? 'Search peer by name or ip...' : tab === 'resources' ? 'Search resource by name or address...' : 'Search clusters...'} />
        )}
        <div className="flex items-center gap-1 px-2 border-b border-neutral-200 dark:border-nb-gray-800 overflow-x-auto overflow-y-hidden">
          {tabBtn('peers', <Monitor size={13} />, 'Peers')}
          {tabBtn('resources', <Share2 size={13} />, 'Resources')}
          {clusters.length > 0 && tabBtn('clusters', <Server size={13} />, 'Proxy Clusters')}
          {tabBtn('containers', <Container size={13} />, 'Container')}
        </div>
        <div className="nb-scroll max-h-[240px] overflow-y-auto flex flex-col gap-1 p-2">
          {tab === 'peers' && (state.loading ? <EmptyLine>Loading peers...</EmptyLine>
            : peersFailed ? <LoadFailed what="Peers" retry={state.retry} />
              : peers.length
                ? peers.map((p) => itemRow(`p-${p.id}`, <PeerOsIcon os={p.os} />, p.name, p.ip,
                  { kind: 'peer', refId: p.id, refLabel: p.name, resolvedHost: p.dns || p.ip, targetType: 'peer', os: p.os }))
                : <EmptyLine>{q ? 'There are no peers matching your search. Please try a different search term.' : 'There are no peers available yet.'}</EmptyLine>)}
          {tab === 'resources' && (state.loading ? <EmptyLine>Loading resources...</EmptyLine>
            : resourcesFailed ? <LoadFailed what="Resources" retry={state.retry} />
              : resources.length
                ? resources.map((r) => itemRow(`r-${r.id}`,
                  r.type === 'domain' ? <Globe size={12} className="shrink-0 text-nb-gray-400" /> : r.type === 'subnet' ? <NetworkIcon size={12} className="shrink-0 text-nb-gray-400" /> : <Workflow size={12} className="shrink-0 text-nb-gray-400" />,
                  r.name, r.address,
                  { kind: 'resource', refId: r.id, refLabel: r.name, resolvedHost: r.address, targetType: ['host', 'domain', 'subnet'].includes(r.type) ? r.type : 'host' }))
                : <EmptyLine>{q ? 'There are no resources matching your search. Please try a different search term.' : 'There are no resources available yet.'}</EmptyLine>)}
          {tab === 'clusters' && (clusterRows.length
            ? clusterRows.map((c) => itemRow(`c-${c.address}`, <Server size={12} className="shrink-0 text-nb-gray-400" />, c.address, '',
              { kind: 'cluster', refId: c.address, refLabel: c.address, resolvedHost: '', targetType: 'cluster' }))
            : <EmptyLine>No proxy clusters available.</EmptyLine>)}
          {tab === 'containers' && itemRow('container', <Container size={12} className="shrink-0 text-nb-gray-400" />,
            'Docker Container', 'by DNS name',
            { kind: 'container', refId: '', refLabel: 'Docker Container', resolvedHost: '', targetType: 'container' })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function ProxyNetworkPicker({ value, onChange, networks, state, placeholder = 'Select the network of the Docker host...' }: {
  value: string;
  onChange: (id: string) => void;
  networks: Network[];
  state: ListState;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const q = search.toLowerCase().trim();
  const rows = networks.filter((n) => !q || (n.name || n.id).toLowerCase().includes(q));
  const sel = networks.find((n) => n.id === value);
  return (
    <Popover open={open} onOpenChange={(next) => { setOpen(next); if (!next) setSearch(''); }}>
      <PopoverTrigger asChild>
        <div role="button" tabIndex={0} className={TRIGGER} data-testid="network-picker">
          {sel ? (
            <span className={CHIP} onClick={(e) => e.stopPropagation()}>
              <NetworkIcon size={12} className="shrink-0 text-nb-gray-400" />
              <span className="truncate max-w-[260px]">{sel.name || sel.id}</span>
              <button type="button" aria-label="Clear" className="text-nb-gray-400 hover:text-red-500" onClick={() => onChange('')}><XIcon size={12} /></button>
            </span>
          ) : (
            <span className="text-neutral-500 dark:text-nb-gray-400/70">{placeholder}</span>
          )}
          <ChevronsUpDown size={16} className="shrink-0 text-nb-gray-400" />
        </div>
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={6} className={PANEL}>
        <PanelSearch value={search} onChange={setSearch} placeholder="Search networks..." />
        <div className="nb-scroll max-h-[240px] overflow-y-auto flex flex-col gap-1 p-2">
          {state.loading ? <EmptyLine>Loading networks...</EmptyLine>
            : state.failed ? <LoadFailed what="Networks" retry={state.retry} />
              : rows.length ? rows.map((n) => (
                <button key={n.id} type="button" onClick={() => { onChange(n.id); setOpen(false); }} data-testid="network-row"
                  className="flex items-center justify-between gap-3 w-full px-2 py-[7px] rounded-md text-left hover:bg-nb-gray-100 dark:hover:bg-nb-gray-800/20 transition-colors">
                  <span className={CHIP}>
                    <NetworkIcon size={12} className="shrink-0 text-nb-gray-400" />
                    <span className="truncate max-w-[270px]">{n.name || n.id}</span>
                  </span>
                  <RadioCircle selected={value === n.id} />
                </button>
              )) : <EmptyLine>{q ? 'There are no networks matching your search.' : 'No networks available.'}</EmptyLine>}
        </div>
      </PopoverContent>
    </Popover>
  );
}

import type { Table } from '@tanstack/react-table';
import dayjs from 'dayjs';
import { History } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import CircleIcon from '@nb/assets/icons/CircleIcon';
import PeerAddressCell from '@nb/modules/peers/PeerAddressCell';
import { PeerOperatingSystemIcon } from '@nb/modules/peers/PeerOperatingSystemIcon';
import type { Peer } from '@/lib/types';

function stop(e: { stopPropagation: () => void }) {
  e.stopPropagation();
}

export function MinimalPeerCards({ table }: { table: Table<Peer> }) {
  return (
    <div className="flex flex-col gap-2.5">
      {table.getRowModel().rows.map((row) => (
        <MinimalPeerCard key={row.id} peer={row.original} />
      ))}
    </div>
  );
}

function MinimalPeerCard({ peer }: { peer: Peer }) {
  const navigate = useNavigate();
  const open = () => navigate(`/peers/${encodeURIComponent(peer.id)}`);
  const lastSeen = peer.connected ? 'just now' : peer.last_seen ? dayjs().to(peer.last_seen) : '-';

  return (
    <div
      role="link"
      tabIndex={0}
      data-row-id={peer.id}
      onClick={open}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target === e.currentTarget) open();
      }}
      className="min-w-0 rounded-lg border border-nb-gray-900 bg-white dark:bg-nb-gray-940 active:bg-nb-gray-930 p-3.5 cursor-pointer transition-colors"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <CircleIcon active={!!peer.connected} size={8} className="shrink-0" />
        <span className="truncate text-sm font-medium text-nb-gray-100">{peer.name || '-'}</span>
      </div>
      <div className="mt-1.5 -ml-3 min-w-0" onClick={stop}>
        <PeerAddressCell peer={peer} fluid />
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-nb-gray-400">
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap"><History size={13} /> {lastSeen}</span>
        {(peer.version || peer.os) && (
          <span className="inline-flex min-w-0 items-center gap-1.5">
            {peer.os && <PeerOperatingSystemIcon os={peer.os} />}
            <span className="truncate">{[peer.version, peer.os].filter(Boolean).join(' · ')}</span>
          </span>
        )}
      </div>
    </div>
  );
}

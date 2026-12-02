import type { ReactNode } from 'react';
import type { Table } from '@tanstack/react-table';
import dayjs from 'dayjs';
import { History } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import CircleIcon from '@nb/assets/icons/CircleIcon';
import { Checkbox } from '@nb/components/Checkbox';
import MultipleGroups from '@nb/components/ui/MultipleGroups';
import { usePeerIssueIcon } from '@nb/modules/peer/PeerIssueIcon';
import PeerAddressCell from '@nb/modules/peers/PeerAddressCell';
import { PeerTags } from '@nb/modules/peers/PeerNameCell';
import { PeerOperatingSystemIcon } from '@nb/modules/peers/PeerOperatingSystemIcon';
import { assignedGroups } from '@/components/peers/peerFilters';
import { cn } from '@nb/utils/helpers';
import type { Peer } from '@/lib/types';
import { SessionTag } from './SessionTag';

type Props = {
  table: Table<Peer>;
  selectable: boolean;
  linkGroups: boolean;
  actions: (peer: Peer) => ReactNode;
};

export function PeerCards({ table, selectable, linkGroups, actions }: Props) {
  return (
    <div className="p-default flex flex-col gap-2.5">
      {table.getRowModel().rows.map((row) => (
        <PeerCard
          key={row.id}
          peer={row.original}
          selected={row.getIsSelected()}
          onSelect={selectable ? (value) => row.toggleSelected(value) : undefined}
          linkGroups={linkGroups}
          actions={actions(row.original)}
        />
      ))}
    </div>
  );
}

function stop(e: { stopPropagation: () => void }) {
  e.stopPropagation();
}

function PeerCard({ peer, selected, onSelect, linkGroups, actions }: {
  peer: Peer;
  selected: boolean;
  onSelect?: (value: boolean) => void;
  linkGroups: boolean;
  actions: ReactNode;
}) {
  const navigate = useNavigate();
  const issueIcon = usePeerIssueIcon(peer);
  const owner = peer.owner_email || peer.owner_name;
  const blockedReason = peer.approval_required && !peer.force_approved ? peer.disapproval_reason : undefined;
  const lastSeen = peer.connected ? 'just now' : peer.last_seen ? dayjs().to(peer.last_seen) : '-';

  return (
    <div
      role="link"
      tabIndex={0}
      data-row-id={peer.id}
      onClick={() => navigate(`/peers/${encodeURIComponent(peer.id)}`)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target === e.currentTarget) navigate(`/peers/${encodeURIComponent(peer.id)}`);
      }}
      className={cn(
        'min-w-0 rounded-lg border p-3.5 cursor-pointer transition-colors',
        selected ? 'border-netbird/50 bg-netbird/5 dark:bg-netbird/10' : 'border-nb-gray-900 bg-white dark:bg-nb-gray-940 active:bg-nb-gray-930',
      )}
    >
      <div className="flex items-start gap-2.5">
        {onSelect && (
          <span className="pt-0.5 shrink-0" onClick={stop}>
            <Checkbox checked={selected} variant="tableCell" onCheckedChange={(value) => onSelect(!!value)} aria-label="Select row" />
          </span>
        )}
        <CircleIcon active={!!peer.connected} size={8} className="mt-[0.45rem] shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="truncate text-sm font-medium text-nb-gray-100">{peer.name || '-'}</span>
            {issueIcon && <span className="shrink-0 flex" onClick={stop}>{issueIcon}</span>}
          </div>
          {owner && <div className="truncate text-xs font-light text-nb-gray-400">{owner}</div>}
          <PeerTags tags={peer.tags} note={peer.note} />
          {blockedReason && <div className="truncate text-xs text-red-500">Blocked: {blockedReason}</div>}
        </div>
        <div className="shrink-0 -mt-1 -mr-4" onClick={stop}>{actions}</div>
      </div>
      <div className="mt-1.5 -ml-3 min-w-0" onClick={stop}>
        <PeerAddressCell peer={peer} fluid />
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-nb-gray-400">
        <span onClick={stop}>
          <MultipleGroups groups={assignedGroups(peer.groupRefs)} countOnly disableRedirect={!linkGroups} />
        </span>
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap"><History size={13} /> {lastSeen}</span>
        {(peer.version || peer.os) && (
          <span className="inline-flex min-w-0 items-center gap-1.5">
            {peer.os && <PeerOperatingSystemIcon os={peer.os} />}
            <span className="truncate">{[peer.version, peer.os].filter(Boolean).join(' · ')}</span>
          </span>
        )}
        <SessionTag peer={peer} />
      </div>
    </div>
  );
}

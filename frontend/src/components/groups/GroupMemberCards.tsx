import type { ReactNode } from 'react';
import type { Row, Table } from '@tanstack/react-table';
import dayjs from 'dayjs';
import { History, MinusCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import CircleIcon from '@nb/assets/icons/CircleIcon';
import Badge from '@nb/components/Badge';
import Button from '@nb/components/Button';
import { Checkbox } from '@nb/components/Checkbox';
import PeerAddressCell from '@nb/modules/peers/PeerAddressCell';
import { PeerOperatingSystemIcon } from '@nb/modules/peers/PeerOperatingSystemIcon';
import UserNameCell from '@nb/modules/users/table-cells/UserNameCell';
import UserRoleCell from '@nb/modules/users/table-cells/UserRoleCell';
import UserStatusCell from '@nb/modules/users/table-cells/UserStatusCell';
import { cn } from '@nb/utils/helpers';
import { neverLoggedIn } from '@/components/users/userRules';
import type { DetailPeer, GroupMemberUser } from '@/lib/types';

function stop(e: { stopPropagation: () => void }) {
  e.stopPropagation();
}

function MemberCard<T extends { id: string }>({ row, canManage, href, children }: {
  row: Row<T>;
  canManage: boolean;
  href: string;
  children: (select: ReactNode) => ReactNode;
}) {
  const navigate = useNavigate();
  const selected = row.getIsSelected();
  const select = canManage ? (
    <span className="shrink-0 flex" onClick={stop}>
      <Checkbox checked={selected} variant="tableCell" onCheckedChange={(value) => row.toggleSelected(!!value)} aria-label="Select row" />
    </span>
  ) : null;
  return (
    <div
      role="link"
      tabIndex={0}
      data-row-id={row.original.id}
      onClick={() => navigate(href)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target === e.currentTarget) navigate(href);
      }}
      className={cn(
        'min-w-0 rounded-lg border p-3 cursor-pointer transition-colors',
        selected ? 'border-netbird/50 bg-netbird/5 dark:bg-netbird/10' : 'border-nb-gray-900 bg-white dark:bg-nb-gray-940 active:bg-nb-gray-930',
      )}
    >
      {children(select)}
    </div>
  );
}

function RemoveButton({ onRemove, disabled }: { onRemove: () => void; disabled: boolean }) {
  return (
    <span className="ml-auto" onClick={stop}>
      <Button variant="default-outline" size="xs" disabled={disabled} onClick={onRemove}>
        <MinusCircle size={14} />
        Remove
      </Button>
    </span>
  );
}

export function GroupUserCards({ table, canManage, removing, onRemove }: {
  table: Table<GroupMemberUser>;
  canManage: boolean;
  removing: boolean;
  onRemove: (user: GroupMemberUser) => void;
}) {
  return (
    <div className="flex flex-col gap-2.5">
      {table.getRowModel().rows.map((row) => {
        const user = row.original;
        return (
          <MemberCard key={row.id} row={row} canManage={canManage} href={`/users/${encodeURIComponent(user.id)}`}>
            {(select) => (
              <>
                <div className="flex items-center gap-2 min-w-0">
                  {select}
                  <div className="min-w-0 flex-1 -ml-2">
                    <UserNameCell user={user} />
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-nb-gray-400">
                  <UserRoleCell user={user} />
                  <UserStatusCell user={user} />
                  {user.is_blocked && <Badge variant="red">Blocked</Badge>}
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <History size={13} />
                    {neverLoggedIn(user.last_login) ? 'Never logged in' : dayjs().to(user.last_login)}
                  </span>
                  {canManage && <RemoveButton disabled={removing} onRemove={() => onRemove(user)} />}
                </div>
              </>
            )}
          </MemberCard>
        );
      })}
    </div>
  );
}

export function GroupPeerCards({ table, canManage, removing, onRemove }: {
  table: Table<DetailPeer>;
  canManage: boolean;
  removing: boolean;
  onRemove: (peer: DetailPeer) => void;
}) {
  return (
    <div className="flex flex-col gap-2.5">
      {table.getRowModel().rows.map((row) => {
        const peer = row.original;
        const lastSeen = peer.connected ? 'just now' : peer.last_seen ? dayjs().to(peer.last_seen) : '-';
        return (
          <MemberCard key={row.id} row={row} canManage={canManage} href={`/peers/${encodeURIComponent(peer.id)}`}>
            {(select) => (
              <>
                <div className="flex items-center gap-2.5 min-w-0">
                  {select}
                  <CircleIcon active={!!peer.connected} size={8} className="shrink-0" />
                  <span className="truncate text-sm font-medium text-nb-gray-100">{peer.name || '-'}</span>
                </div>
                {peer.owner_email && <div className="mt-0.5 truncate text-xs font-light text-nb-gray-400">{peer.owner_email}</div>}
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
                  {canManage && <RemoveButton disabled={removing} onRemove={() => onRemove(peer)} />}
                </div>
              </>
            )}
          </MemberCard>
        );
      })}
    </div>
  );
}

export function AssignCandidateCards<T extends { id: string }>({ table, render }: {
  table: Table<T>;
  render: (item: T) => ReactNode;
}) {
  return (
    <div className="p-default flex flex-col gap-2">
      {table.getRowModel().rows.map((row) => (
        <label
          key={row.id}
          data-row-id={row.original.id}
          className={cn(
            'flex min-w-0 items-center gap-3 rounded-lg border px-3 py-2 cursor-pointer transition-colors',
            row.getIsSelected() ? 'border-netbird/50 bg-netbird/5 dark:bg-netbird/10' : 'border-nb-gray-900 bg-white dark:bg-nb-gray-940',
          )}
        >
          <Checkbox checked={row.getIsSelected()} variant="tableCell" onCheckedChange={(value) => row.toggleSelected(!!value)} aria-label="Select row" />
          <div className="min-w-0 flex-1">{render(row.original)}</div>
        </label>
      ))}
    </div>
  );
}

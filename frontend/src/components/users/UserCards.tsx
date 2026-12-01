import type { Table } from '@tanstack/react-table';
import { History } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import MultipleGroups from '@nb/components/ui/MultipleGroups';
import UserActionCell from '@nb/modules/users/table-cells/UserActionCell';
import UserNameCell from '@nb/modules/users/table-cells/UserNameCell';
import UserRoleCell from '@nb/modules/users/table-cells/UserRoleCell';
import UserStatusCell from '@nb/modules/users/table-cells/UserStatusCell';
import type { UserRow } from '@nb/modules/users/UsersTable';
import { useViewer } from '@/contexts/ViewerContext';
import { neverLoggedIn, userStatus } from './userRules';

function stop(e: { stopPropagation: () => void }) {
  e.stopPropagation();
}

export function UserCards({ table }: { table: Table<UserRow> }) {
  return (
    <div className="p-default flex flex-col gap-2.5">
      {table.getRowModel().rows.map((row) => (
        <UserCard key={row.id} user={row.original} />
      ))}
    </div>
  );
}

function UserCard({ user }: { user: UserRow }) {
  const navigate = useNavigate();
  const { tenantAdmin } = useViewer();
  const open = () => navigate(`/users/${encodeURIComponent(user.id)}`);
  const hasActions = tenantAdmin && (user.can_delete || userStatus(user).key === 'invited');

  return (
    <div
      role="link"
      tabIndex={0}
      data-row-id={user.id}
      onClick={open}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target === e.currentTarget) open();
      }}
      className="min-w-0 rounded-lg border border-nb-gray-900 bg-white dark:bg-nb-gray-940 active:bg-nb-gray-930 p-3 cursor-pointer transition-colors"
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1 -ml-2">
          <UserNameCell user={user} isCurrent={user.is_current} />
        </div>
        {hasActions && (
          <div className="shrink-0 -mr-4" onClick={stop}>
            <UserActionCell user={user} canDelete={user.can_delete} />
          </div>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-nb-gray-400">
        <UserRoleCell user={user} />
        <UserStatusCell user={user} />
        {user.group_badges.length > 0 && (
          <span onClick={stop}>
            <MultipleGroups groups={user.group_badges} label="Auto-assigned Groups" countOnly />
          </span>
        )}
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <History size={13} />
          {neverLoggedIn(user.last_login) ? 'Never logged in' : dayjs().to(user.last_login)}
        </span>
      </div>
    </div>
  );
}

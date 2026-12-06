// Modified by netbird-control on 2026-12-03. See NOTICE.md.
import Button from "@nb/components/Button";
import HelpText from "@nb/components/HelpText";
import { Label } from "@nb/components/Label";
import { PeerGroupSelector } from "@nb/components/PeerGroupSelector";
import GroupBadge from "@nb/components/ui/GroupBadge";
import { cn } from "@nb/utils/helpers";
import {
  ArrowRightIcon,
  ChevronDownIcon,
  MinusCircleIcon,
  PlusIcon,
} from "lucide-react";
import * as React from "react";
import { useMemo } from "react";
import { Group } from "@nb/interfaces/Group";
import { Role } from "@nb/interfaces/User";
import {
  HorizontalUsersStack,
  type StackUser,
} from "@nb/modules/users/HorizontalUsersStack";
import { UserRoles, UserRoleSelector } from "@nb/modules/users/UserRoleSelector";
import { groupsNotAdded } from "@/lib/mspTenants";
import { useGroups, useUsers } from "@/lib/queries";
import type { TenantGroup } from "@/lib/types";

type Props = {
  tenantGroups: TenantGroup[];
  setTenantGroups: React.Dispatch<React.SetStateAction<TenantGroup[]>>;
};

export const MSPTenantPermissionsTab = ({
  tenantGroups,
  setTenantGroups,
}: Props) => {
  const { data: allGroups } = useGroups();
  const { data: users } = useUsers();

  const groupOptions = useMemo<Group[] | undefined>(
    () =>
      groupsNotAdded(allGroups, tenantGroups)?.map((g) => ({
        id: g.id,
        name: g.name,
        issued: g.issued as Group["issued"],
        peers_count: g.peers_count,
        resources_count: g.resources_count,
      })),
    [allGroups, tenantGroups],
  );

  const groups = useMemo<Group[]>(
    () =>
      tenantGroups.map((tg) => ({
        id: tg.id,
        name:
          allGroups?.find((g) => g.id === tg.id)?.name || tg.name || tg.id,
      })),
    [tenantGroups, allGroups],
  );

  const onGroupsChange: React.Dispatch<React.SetStateAction<Group[]>> = (
    action,
  ) =>
    setTenantGroups((prev) => {
      const current = prev.map((tg) => ({ id: tg.id, name: tg.name || tg.id }));
      const next = typeof action === "function" ? action(current) : action;
      return next.map((g) => {
        const kept = prev.find((tg) => tg.id === g.id);
        return kept ?? { id: g.id as string, name: g.name, role: Role.Admin };
      });
    });

  const handleGroupRemove = (group: Group) =>
    setTenantGroups((prev) => prev.filter((g) => g.id !== group.id));

  const handleListItemChange = (group: Group, role: Role) =>
    setTenantGroups((prev) =>
      prev.map((g) => (g.id === group.id ? { ...g, role } : g)),
    );

  const membersOf = (groupId?: string): StackUser[] =>
    (users || [])
      .filter((u) => u.groups?.some((g) => g.id === groupId))
      .map((u) => ({ id: u.id, name: u.name, email: u.email }));

  return (
    <div>
      <div
        className={"flex flex-wrap gap-4 justify-between w-full items-start"}
      >
        <div>
          <Label>Permissions (Required)</Label>
          <HelpText>
            Add user groups to grant them access to this tenant.
          </HelpText>
        </div>
        <div>
          <PeerGroupSelector
            groups={groupOptions}
            customTrigger={
              <Button
                variant={"secondary"}
                size={"xs"}
                stopPropagation={false}
                className={"pl-3"}
                data-testid={"tenant-add-group"}
              >
                <PlusIcon size={14} />
                Add Group
              </Button>
            }
            onChange={onGroupsChange}
            values={groups}
            popoverWidth={320}
            showResourceCounter={false}
            align={"end"}
          />
        </div>
      </div>

      {groups.length > 0 && (
        <div
          className={cn(
            "rounded-md overflow-hidden mt-3 py-2.5",
            "border border-nb-gray-900 bg-nb-gray-920/30",
          )}
          data-testid={"tenant-permission-groups"}
        >
          {groups.map((group) => (
            <ListItem
              group={group}
              key={group.id || group.name}
              role={
                tenantGroups.find((g) => g.id === group.id)?.role as
                  | Role
                  | undefined
              }
              members={membersOf(group.id)}
              onRemove={() => handleGroupRemove(group)}
              onChange={(role) => handleListItemChange(group, role)}
            />
          ))}
        </div>
      )}
    </div>
  );
};

type ListItemProps = {
  group: Group;
  members: StackUser[];
  onRemove?: () => void;
  role?: Role;
  onChange: (role: Role) => void;
};

const ListItem = ({
  group,
  members,
  onRemove,
  onChange,
  role,
}: ListItemProps) => {
  const selectedRole =
    UserRoles.find((r) => r.value === role) ||
    UserRoles.find((r) => r.value === Role.Admin)!;

  return (
    <div
      className={
        "flex flex-wrap gap-2 justify-between items-center py-2 px-4"
      }
    >
      <div className={"flex items-center gap-2 min-w-0"}>
        <GroupBadge group={group} />
        <ArrowRightIcon size={14} className={"shrink-0"} />
        <HorizontalUsersStack users={members} />
      </div>
      <div className={"flex items-center gap-1 justify-end ml-auto"}>
        <UserRoleSelector
          value={role}
          onChange={onChange}
          hideOwner={true}
          hideBillingAdmin={true}
          popoverWidth={200}
          align={"end"}
          customTrigger={
            <Button
              variant={"default-outline"}
              size={"xs"}
              className={cn(
                "!text-[0.82rem] pr-2 pl-3 !text-nb-gray-300 h-[35px]",
                "group-data-[state=open]/user-role-selector:bg-nb-gray-900/30 group-data-[state=open]/user-role-selector:border-nb-gray-800/50",
              )}
              stopPropagation={false}
            >
              <selectedRole.icon size={14} width={14} />
              {selectedRole.name}
              <ChevronDownIcon size={14} />
            </Button>
          }
        />
        <Button
          className={"h-[35px]"}
          variant={"default-outline"}
          onClick={onRemove}
          aria-label={`Remove ${group.name}`}
        >
          <MinusCircleIcon size={14} />
        </Button>
      </div>
    </div>
  );
};

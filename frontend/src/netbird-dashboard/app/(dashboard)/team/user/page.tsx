// Modified by netbird-control on 2026-12-02. See NOTICE.md.
"use client";

import Breadcrumbs from "@nb/components/Breadcrumbs";
import Button from "@nb/components/Button";
import Card from "@nb/components/Card";
import HelpText from "@nb/components/HelpText";
import { Label } from "@nb/components/Label";
import Separator from "@nb/components/Separator";
import GroupBadge from "@nb/components/ui/GroupBadge";
import { PageNotFound } from "@nb/components/ui/PageNotFound";
import TextWithTooltip from "@nb/components/ui/TextWithTooltip";
import { IconSettings2 } from "@tabler/icons-react";
import { getAvatarStyle } from "@nb/utils/avatar";
import { cn, generateColorFromString } from "@nb/utils/helpers";
import dayjs from "dayjs";
import {
  Ban,
  GalleryHorizontalEnd,
  History,
  Loader2,
  Mail,
  Trash2,
  User2,
  UserSearch,
} from "lucide-react";
import { useMemo } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { UserMfaListItem } from "@nb/cloud/mfa/UserMFAListItem";
import type { Group } from "@nb/interfaces/Group";
import { Role } from "@nb/interfaces/User";
import UserBlockCell from "@nb/modules/users/table-cells/UserBlockCell";
import UserStatusCell from "@nb/modules/users/table-cells/UserStatusCell";
import { UserPeersSection } from "@nb/modules/users/UserPeersSection";
import { UserResendInviteButton } from "@nb/modules/users/UserResendInviteButton";
import { UserRoleSelector } from "@nb/modules/users/UserRoleSelector";
import {
  isOwner,
  isViewerUser,
  neverLoggedIn,
  userLabel,
  userStatus,
} from "@/components/users/userRules";
import { useConfirm } from "@/contexts/ConfirmContext";
import { useViewer } from "@/contexts/ViewerContext";
import { useDeleteUser, useNetbirdRefresh } from "@/lib/mutations";
import { useGroups, useUserDetail } from "@/lib/queries";
import type { UserDetail } from "@/lib/types";

export default function UserPage() {
  const { id = "" } = useParams();
  const { data: user, isPending, isError, refetch } = useUserDetail(id);

  if (isPending) {
    return (
      <div className={"flex justify-center py-16 text-nb-gray-400"}>
        <Loader2 size={20} className={"animate-spin"} />
      </div>
    );
  }

  if (isError || !user) {
    return (
      <PageNotFound
        title={"User Not Found"}
        description={"This user may no longer exist."}
      />
    );
  }

  return <UserOverview user={user} refetch={refetch} />;
}

type Props = {
  user: UserDetail;
  refetch: () => void;
};

function UserOverview({ user, refetch }: Readonly<Props>) {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const deleteUser = useDeleteUser();
  const refresh = useNetbirdRefresh();
  const { viewer, tenantAdmin, canCheckAccess } = useViewer();
  const { data: groups } = useGroups(tenantAdmin);
  const isServiceUser = !!user?.is_service_user;

  const isSelf = isViewerUser(user, viewer);
  const canDelete = tenantAdmin && !isOwner(user) && !isSelf;
  const canBlock = tenantAdmin && !isOwner(user) && !isSelf;
  const canResetMfa = tenantAdmin && !isServiceUser;
  const canResend = tenantAdmin && userStatus(user).key === "invited";
  const showCheckAccess = canCheckAccess && !isServiceUser;

  const userGroups = useMemo<Group[]>(() => {
    const groupById = new Map((groups ?? []).map((g) => [g.id, g]));
    return user.groups.map((ref) => ({
      id: ref.id,
      name: groupById.get(ref.id)?.name ?? ref.name,
      issued: groupById.get(ref.id)?.issued as Group["issued"],
    }));
  }, [user.groups, groups]);

  const openDeleteConfirm = async () => {
    const choice = await confirm({
      title: "Delete User?",
      message: `Deleting "${userLabel(user)}" will remove their devices and remove dashboard access. This action cannot be undone.`,
      confirmText: "Delete",
    });
    if (!choice) return;
    try {
      await deleteUser.mutateAsync(user.id);
      navigate("/users");
    } catch (error) {
      await confirm({
        title: "Delete Failed",
        message: (error as Error).message,
        confirmText: "OK",
      });
    }
  };

  const displayName = user.name || user.email || user.id;

  return (
    <>
      <div className={"p-default py-6 mb-4"}>
        <Breadcrumbs>
          {tenantAdmin ? (
            <Breadcrumbs.Item
              href={isServiceUser ? "/users?tab=service-users" : "/users"}
              label={isServiceUser ? "Service Users" : "Users"}
              icon={
                isServiceUser ? (
                  <IconSettings2 size={17} />
                ) : (
                  <User2 size={16} />
                )
              }
            />
          ) : (
            <Breadcrumbs.Item
              label={"My Account"}
              icon={<User2 size={16} />}
            />
          )}
          <Breadcrumbs.Item label={displayName} active />
        </Breadcrumbs>

        <div
          className={
            "flex justify-between max-w-6xl gap-x-6 gap-y-4 flex-wrap items-start"
          }
        >
          <div className={"min-w-0"}>
            <div className={"flex items-center gap-3 min-w-0"}>
              <div
                className={cn(
                  "w-10 h-10 shrink-0 rounded-full relative flex items-center justify-center text-nb-gray-100 dark:text-white uppercase text-md font-medium bg-nb-gray-900",
                  !isServiceUser && "initials-avatar",
                )}
                style={
                  isServiceUser
                    ? undefined
                    : getAvatarStyle(
                        user?.name
                          ? generateColorFromString(
                              user?.name || user?.id || "System User",
                            )
                          : "#808080",
                      )
                }
              >
                {isServiceUser ? (
                  <IconSettings2 size={16} />
                ) : (
                  displayName.charAt(0)
                )}
              </div>
              <h1
                className={"flex items-center gap-3 min-w-0 break-words"}
                title={user?.id}
              >
                <span className={"min-w-0 break-all sm:break-normal"}>
                  {displayName}
                </span>
              </h1>
            </div>
          </div>
          {(showCheckAccess || canResend || canDelete) && (
            <div className={"flex gap-3 flex-wrap"}>
              {showCheckAccess && (
                <Button
                  variant={"secondary"}
                  onClick={() =>
                    navigate(
                      `/access?section=check&user=${encodeURIComponent(user.id)}`,
                    )
                  }
                >
                  <UserSearch size={16} />
                  Check Access
                </Button>
              )}
              {canResend && (
                <UserResendInviteButton
                  userId={user.id}
                  email={user.email}
                  label={"Resend Invitation"}
                  size={"sm"}
                />
              )}
              {canDelete && (
                <Button
                  variant={"danger-outline"}
                  onClick={openDeleteConfirm}
                  disabled={deleteUser.isPending}
                >
                  <Trash2 size={16} />
                  Delete User
                </Button>
              )}
            </div>
          )}
        </div>

        <div
          className={
            "flex flex-col lg:flex-row gap-10 w-full mt-8 max-w-6xl items-start"
          }
        >
          <div className={"w-full lg:w-1/2 min-w-0"}>
            <UserInformationCard
              user={user}
              canBlock={canBlock}
              canResetMfa={canResetMfa}
            />
          </div>
          <div className={"flex flex-col gap-8 w-full lg:w-1/2 min-w-0"}>
            <div>
              <Label>Auto-assigned groups</Label>
              <HelpText>
                Groups assigned to peers added by this user.
              </HelpText>
              <div
                className={cn(
                  "min-h-[46px] w-full flex items-center gap-2 flex-wrap py-2 px-3",
                  "border border-neutral-200 dark:border-nb-gray-700 rounded-md bg-white dark:bg-nb-gray-900/40 text-sm",
                )}
                data-testid={"user-group-list"}
              >
                {userGroups.length > 0 ? (
                  userGroups.map((group) => (
                    <GroupBadge
                      key={group.id}
                      group={group}
                      className={"py-[3px]"}
                      redirectToGroupPage={tenantAdmin}
                    />
                  ))
                ) : (
                  <span className={"pl-1 text-nb-gray-400"}>
                    Not a member of any group.
                  </span>
                )}
              </div>
            </div>
            <div>
              <Label>User Role</Label>
              <HelpText>The access permissions assigned to this user.</HelpText>
              {/* 320px: enough for the longest role name and for the tab row
                  in the dropdown, without stretching across the column. */}
              <div className={"max-w-[320px]"}>
                <UserRoleSelector
                  value={(user.role || Role.User) as Role}
                  onChange={() => undefined}
                  disabled={true}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      <Separator />

      <div className={"pt-8"}>
        <UserPeersSection
          peers={user.peers}
          onRefresh={() => {
            refresh
              .mutateAsync()
              .catch(() => undefined)
              .then(() => refetch());
          }}
        />
      </div>
    </>
  );
}

function UserInformationCard({
  user,
  canBlock,
  canResetMfa,
}: Readonly<{ user: UserDetail; canBlock: boolean; canResetMfa: boolean }>) {
  const lastLogin = user.last_login;

  return (
    <Card className={"w-full"}>
      <Card.List>
        <Card.ListItem
          tooltip={false}
          label={
            <>
              <User2 size={16} />
              {user.name ? "Name" : "User ID"}
            </>
          }
          value={<LongValue text={user.name || user.id} />}
        />

        <Card.ListItem
          tooltip={false}
          label={
            <>
              <Mail size={16} />
              E-Mail
            </>
          }
          value={<LongValue text={user.email || "-"} />}
        />

        <Card.ListItem
          tooltip={false}
          label={
            <>
              <GalleryHorizontalEnd size={16} />
              Status
            </>
          }
          value={<UserStatusCell user={user} />}
        />

        {canResetMfa && <UserMfaListItem user={user} />}

        {canBlock && (
          <Card.ListItem
            tooltip={false}
            label={
              <>
                <Ban size={16} />
                Block User
              </>
            }
            value={<UserBlockCell user={user} />}
          />
        )}

        <Card.ListItem
          tooltip={false}
          label={
            <>
              <History size={16} />
              Last login
            </>
          }
          value={
            neverLoggedIn(lastLogin)
              ? "Never"
              : dayjs(lastLogin).format("D MMMM, YYYY [at] h:mm A") +
                " (" +
                dayjs().to(lastLogin) +
                ")"
          }
        />
      </Card.List>
    </Card>
  );
}

function LongValue({ text }: Readonly<{ text: string }>) {
  return (
    <>
      <span className={"sm:hidden break-all"}>{text}</span>
      <span className={"max-sm:hidden min-w-0"}>
        <TextWithTooltip text={text} maxChars={40} />
      </span>
    </>
  );
}

// Modified by netbird-control on 2026-12-02. See NOTICE.md.
"use client";

import InlineLink from "@nb/components/InlineLink";
import Paragraph from "@nb/components/Paragraph";
import { usePortalElement } from "@nb/hooks/usePortalElement";
import { ExternalLinkIcon } from "lucide-react";
import { useMemo } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import UsersTable from "@nb/modules/users/UsersTable";
import UsersTabs, { type UsersTab } from "@nb/modules/users/UsersTabs";
import { useNetbirdRefresh } from "@/lib/mutations";
import { useGroups, useUsers } from "@/lib/queries";

export default function TeamUsers() {
  const [searchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  const tab: UsersTab = tabParam === "service-users" ? "service-users" : "users";

  const { data: users, isPending, error, refetch } = useUsers();
  const { data: groups } = useGroups();
  const refresh = useNetbirdRefresh();

  const tabUsers = useMemo(
    () =>
      users?.filter(
        (u) => !!u.is_service_user === (tab === "service-users"),
      ),
    [users, tab],
  );

  const { ref: headingRef, portalTarget } =
    usePortalElement<HTMLHeadingElement>();

  if (tabParam === "groups") return <Navigate to={"/groups"} replace />;

  return (
    <>
      <div className={"p-default py-6"}>
        <h1 ref={headingRef}>{tab === "users" ? "Users" : "Service Users"}</h1>
        {tab === "users" ? (
          <Paragraph>
            Manage users and their permissions. Same-domain email users are
            added automatically on first sign-in.{" "}
            <InlineLink
              href={"https://docs.netbird.io/how-to/add-users-to-your-network"}
              target={"_blank"}
            >
              Learn more
              <ExternalLinkIcon size={12} />
            </InlineLink>
          </Paragraph>
        ) : (
          <Paragraph>
            Use service users to create API tokens and avoid losing automated
            access.{" "}
            <InlineLink
              href={"https://docs.netbird.io/how-to/access-netbird-public-api"}
              target={"_blank"}
            >
              Learn more
              <ExternalLinkIcon size={12} />
            </InlineLink>
          </Paragraph>
        )}
      </div>
      <UsersTabs current={tab} />
      <UsersTable
        key={tab}
        tab={tab}
        users={tabUsers}
        groups={groups}
        isLoading={isPending}
        loadError={users || !error ? undefined : error.message}
        headingTarget={portalTarget}
        onRefresh={() => {
          refresh
            .mutateAsync()
            .catch(() => undefined)
            .then(() => refetch());
        }}
      />
    </>
  );
}

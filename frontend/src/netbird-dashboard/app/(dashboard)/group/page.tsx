// Modified by netbird-control on 2026-12-02. See NOTICE.md.
"use client";

import Breadcrumbs from "@nb/components/Breadcrumbs";
import FullTooltip from "@nb/components/FullTooltip";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@nb/components/Tabs";
import FullScreenLoading from "@nb/components/ui/FullScreenLoading";
import { GroupBadgeIcon } from "@nb/components/ui/GroupBadgeIcon";
import { PageNotFound } from "@nb/components/ui/PageNotFound";
import { RestrictedAccess } from "@nb/components/ui/RestrictedAccess";
import useRedirect from "@nb/hooks/useRedirect";
import useFetchApi from "@nb/utils/api";
import { cn, singularize } from "@nb/utils/helpers";
import { FolderGit2Icon, Layers3Icon, PencilIcon } from "lucide-react";
import { useSearchParams } from "next/navigation";
import React, { useState } from "react";
import AccessControlIcon from "@nb/assets/icons/AccessControlIcon";
import DNSIcon from "@nb/assets/icons/DNSIcon";
import DNSZoneIcon from "@nb/assets/icons/DNSZoneIcon";
import NetworkRoutesIcon from "@nb/assets/icons/NetworkRoutesIcon";
import PeerIcon from "@nb/assets/icons/PeerIcon";
import SetupKeysIcon from "@nb/assets/icons/SetupKeysIcon";
import TeamIcon from "@nb/assets/icons/TeamIcon";
import { GroupProvider, useGroupContext } from "@nb/contexts/GroupProvider";
import { usePermissions } from "@nb/contexts/PermissionsProvider";
import RoutesProvider from "@nb/contexts/RoutesProvider";
import { Group, GROUP_TOOLTIP_TEXT } from "@nb/interfaces/Group";
import PageContainer from "@nb/layouts/PageContainer";
import { GroupDNSZonesSection } from "@nb/modules/groups/details/GroupDNSZonesSection";
import { GroupNameserversSection } from "@nb/modules/groups/details/GroupNameserversSection";
import { GroupNetworkRoutesSection } from "@nb/modules/groups/details/GroupNetworkRoutesSection";
import { GroupPeersSection } from "@nb/modules/groups/details/GroupPeersSection";
import { GroupPoliciesSection } from "@nb/modules/groups/details/GroupPoliciesSection";
import { GroupResourcesSection } from "@nb/modules/groups/details/GroupResourcesSection";
import { GroupSetupKeysSection } from "@nb/modules/groups/details/GroupSetupKeysSection";
import { GroupUsersSection } from "@nb/modules/groups/details/GroupUsersSection";
import useGroupDetails from "@nb/modules/groups/details/useGroupDetails";

export default function GroupPage() {
  const queryParameter = useSearchParams();
  const { isRestricted } = usePermissions();
  const groupId = queryParameter.get("id");
  const {
    data: group,
    isLoading,
    error,
  } = useFetchApi<Group>(`/groups/${groupId}`, true);

  useRedirect("/groups", false, !groupId || isRestricted);

  if (isRestricted) {
    return (
      <PageContainer>
        <RestrictedAccess page={"Group Information"} />
      </PageContainer>
    );
  }

  if (error)
    return (
      <PageNotFound
        title={error?.message}
        description={
          "The group you are attempting to access cannot be found. It may have been deleted, or you may not have permission to view it. Please verify the URL or return to the dashboard."
        }
      />
    );

  return group && !isLoading ? (
    <PageContainer>
      <RoutesProvider>
        <GroupProvider group={group} isDetailPage={true}>
          <div className={"p-default py-6 pb-0 w-full mb-[6px]"}>
            <Breadcrumbs>
              <Breadcrumbs.Item
                href={"/groups"}
                label={"Groups"}
                icon={<FolderGit2Icon size={14} />}
              />
              <Breadcrumbs.Item label={group.name} active />
            </Breadcrumbs>
            <GroupDetailsName />
          </div>
          <GroupOverviewTabs group={group} />
        </GroupProvider>
      </RoutesProvider>
    </PageContainer>
  ) : (
    <FullScreenLoading />
  );
}

const GroupDetailsName = () => {
  const { group, isJWTGroup, isAllowedToRename, openGroupRenameModal } =
    useGroupContext();
  const { permission } = usePermissions();

  return (
    <div className={"w-full"}>
      <h1 className={"flex items-center gap-3 w-full whitespace-nowrap"}>
        <GroupBadgeIcon id={group?.id} issued={group?.issued} size={20} />
        {group.name}
        {group.name !== "All" && permission?.groups?.update && (
          <div>
            <FullTooltip
              content={
                <div className={"text-xs max-w-xs"}>
                  {isJWTGroup
                    ? GROUP_TOOLTIP_TEXT.RENAME.JWT
                    : GROUP_TOOLTIP_TEXT.RENAME.INTEGRATION}
                </div>
              }
              interactive={false}
              disabled={isAllowedToRename}
              className={"w-full block"}
            >
              <div
                className={cn(
                  "flex h-8 w-8 items-center justify-center gap-2 text-nb-gray-300 dark:text-neutral-300 hover:text-nb-gray-100 dark:hover:text-neutral-100 transition-all hover:bg-nb-gray-800/60 rounded-md cursor-pointer",
                  !isAllowedToRename &&
                    "opacity-40 cursor-not-allowed pointer-events-none",
                )}
                onClick={openGroupRenameModal}
              >
                <PencilIcon size={16} />
              </div>
            </FullTooltip>
          </div>
        )}
      </h1>
    </div>
  );
};

const validAllGroupTabs = [
  "policies",
  "resources",
  "network-routes",
  "nameservers",
  "zones",
];

const validOtherGroupTabs = ["users", "peers", "setup-keys"];

const GroupOverviewTabs = ({ group }: { group: Group }) => {
  const searchParams = useSearchParams();

  const getInitialTab = () => {
    const isAllGroup = group.name === "All";
    const tabParam = searchParams.get("tab");
    const validTabs = isAllGroup
      ? validAllGroupTabs
      : [...validAllGroupTabs, ...validOtherGroupTabs];
    if (tabParam === null) return isAllGroup ? "policies" : "users";
    if (isAllGroup) {
      return validTabs.includes(tabParam) ? tabParam : "policies";
    }
    return validTabs.includes(tabParam) ? tabParam : "users";
  };

  const [tab, setTab] = useState(getInitialTab());
  const { groupDetails, isLoading } = useGroupDetails(group?.id || "");

  const peersCount = groupDetails?.peers_count || 0;
  const usersCount = groupDetails?.users?.length || 0;
  const policiesCount = groupDetails?.policies?.length || 0;
  const resourcesCount = groupDetails?.resources_count || 0;
  const routesCount = groupDetails?.routes?.length || 0;
  const nameserversCount = groupDetails?.nameservers?.length || 0;
  const zonesCount = groupDetails?.zones?.length || 0;
  const setupKeysCount = groupDetails?.setupKeys?.length || 0;

  return (
    <Tabs
      defaultValue={tab}
      onValueChange={(v) => setTab(v)}
      value={tab}
      className={"pt-2 pb-0 mb-0"}
    >
      <TabsList justify={"start"} className={"px-8"}>
        {group.name !== "All" && (
          <TabsTrigger
            value={"users"}
            data-testid="group-tab-users"
            className={groupDetails === null ? "animate-pulse" : ""}
          >
            <TeamIcon
              size={12}
              className={
                "fill-nb-gray-500 group-data-[state=active]/trigger:fill-netbird transition-all"
              }
            />
            {singularize("Users", usersCount)}
          </TabsTrigger>
        )}

        {group.name !== "All" && (
          <TabsTrigger
            value={"peers"}
            data-testid="group-tab-peers"
            className={groupDetails === null ? "animate-pulse" : ""}
          >
            <PeerIcon
              size={12}
              className={
                "fill-nb-gray-500 group-data-[state=active]/trigger:fill-netbird transition-all"
              }
            />
            {singularize("Peers", peersCount)}
          </TabsTrigger>
        )}

        <TabsTrigger
          value={"policies"}
          data-testid="group-tab-policies"
          className={groupDetails === null ? "animate-pulse" : ""}
        >
          <AccessControlIcon
            size={12}
            className={
              "fill-nb-gray-500 group-data-[state=active]/trigger:fill-netbird transition-all"
            }
          />
          {singularize("Policies", policiesCount)}
        </TabsTrigger>

        <TabsTrigger
          value={"resources"}
          data-testid="group-tab-resources"
          className={groupDetails === null ? "animate-pulse" : ""}
        >
          <Layers3Icon size={14} />
          {singularize("Resources", resourcesCount)}
        </TabsTrigger>

        <TabsTrigger
          value={"network-routes"}
          data-testid="group-tab-network-routes"
          className={groupDetails === null ? "animate-pulse" : ""}
        >
          <NetworkRoutesIcon
            size={12}
            className={
              "fill-nb-gray-500 group-data-[state=active]/trigger:fill-netbird transition-all"
            }
          />
          {singularize("Network Routes", routesCount)}
        </TabsTrigger>

        <TabsTrigger
          value={"nameservers"}
          data-testid="group-tab-nameservers"
          className={groupDetails === null ? "animate-pulse" : ""}
        >
          <DNSIcon
            size={12}
            className={
              "fill-nb-gray-500 group-data-[state=active]/trigger:fill-netbird transition-all"
            }
          />
          {singularize("Nameservers", nameserversCount)}
        </TabsTrigger>

        <TabsTrigger
          value={"zones"}
          data-testid="group-tab-zones"
          className={groupDetails === null ? "animate-pulse" : ""}
        >
          <DNSZoneIcon
            size={16}
            className={
              "fill-nb-gray-500 group-data-[state=active]/trigger:fill-netbird transition-all"
            }
          />
          {singularize("Zones", zonesCount)}
        </TabsTrigger>

        {group.name !== "All" && (
          <TabsTrigger
            value={"setup-keys"}
            data-testid="group-tab-setup-keys"
            className={groupDetails === null ? "animate-pulse" : ""}
          >
            <SetupKeysIcon
              size={12}
              className={
                "fill-nb-gray-500 group-data-[state=active]/trigger:fill-netbird transition-all"
              }
            />
            {singularize("Setup Keys", setupKeysCount)}
          </TabsTrigger>
        )}
      </TabsList>

      <TabsContent value={"users"} className={"pb-8"}>
        <GroupUsersSection users={groupDetails?.users} isLoading={isLoading} />
      </TabsContent>

      <TabsContent value={"peers"} className={"pb-8"}>
        <GroupPeersSection
          peers={groupDetails?.peersOfGroup}
          isLoading={isLoading}
        />
      </TabsContent>

      <TabsContent value={"policies"} className={"pb-8"}>
        <GroupPoliciesSection
          policies={groupDetails?.policies}
          isLoading={isLoading}
        />
      </TabsContent>

      <TabsContent value={"resources"} className={"pb-8"}>
        <GroupResourcesSection
          resources={groupDetails?.networkResources}
          isLoading={isLoading}
        />
      </TabsContent>

      <TabsContent value={"network-routes"} className={"pb-8"}>
        <GroupNetworkRoutesSection
          routes={groupDetails?.routes}
          isLoading={isLoading}
        />
      </TabsContent>

      <TabsContent value={"nameservers"} className={"pb-8"}>
        <GroupNameserversSection
          nameserverGroups={groupDetails?.nameservers}
          isLoading={isLoading}
        />
      </TabsContent>

      <TabsContent value={"zones"} className={"pb-8"}>
        <GroupDNSZonesSection
          zones={groupDetails?.zones}
          isLoading={isLoading}
        />
      </TabsContent>

      <TabsContent value={"setup-keys"} className={"pb-8"}>
        <GroupSetupKeysSection
          setupKeys={groupDetails?.setupKeys}
          isLoading={isLoading}
        />
      </TabsContent>
    </Tabs>
  );
};

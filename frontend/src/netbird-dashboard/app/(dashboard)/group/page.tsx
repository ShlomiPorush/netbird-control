// Modified by netbird-control on 2026-12-02. See NOTICE.md.
"use client";

import Breadcrumbs from "@nb/components/Breadcrumbs";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@nb/components/Tabs";
import { GroupBadgeIcon } from "@nb/components/ui/GroupBadgeIcon";
import { PageNotFound } from "@nb/components/ui/PageNotFound";
import { singularize } from "@nb/utils/helpers";
import { FolderGit2Icon, Loader2, PencilIcon } from "lucide-react";
import { useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import CircleIcon from "@nb/assets/icons/CircleIcon";
import type { Group } from "@nb/interfaces/Group";
import { EditGroupNameModal } from "@nb/modules/groups/EditGroupNameModal";
import { GroupPeersSection } from "@nb/modules/groups/details/GroupPeersSection";
import { GroupUsersSection } from "@nb/modules/groups/details/GroupUsersSection";
import {
  GroupNameserversSection,
  GroupPoliciesSection,
  GroupResourcesSection,
  GroupRoutesSection,
  GroupSetupKeysSection,
  GroupZonesSection,
} from "@/components/groups/GroupReferenceSections";
import { GROUP_TAB_ICONS } from "@/components/groups/groupIcons";
import {
  defaultGroupTab,
  GROUP_TABS,
  type GroupTab,
  groupInUse,
  isAllGroup,
} from "@/components/groups/groupRules";
import { useViewer } from "@/contexts/ViewerContext";
import { useRenameGroup } from "@/lib/mutations";
import { useGroupDetail } from "@/lib/queries";
import type { GroupDetail } from "@/lib/types";

export default function GroupPage() {
  const { id = "" } = useParams();
  const { data: group, isPending, isError } = useGroupDetail(id);

  if (isPending) {
    return (
      <div className={"flex justify-center py-16 text-nb-gray-400"}>
        <Loader2 size={20} className={"animate-spin"} />
      </div>
    );
  }

  if (isError || !group) {
    return (
      <PageNotFound
        title={"Group Not Found"}
        description={"This group may no longer exist."}
      />
    );
  }

  return (
    <>
      <div className={"p-default py-6 pb-0 w-full mb-[6px]"}>
        <Breadcrumbs>
          <Breadcrumbs.Item
            href={"/groups"}
            label={"Groups"}
            icon={<FolderGit2Icon size={14} />}
          />
          <Breadcrumbs.Item label={group.name} active />
        </Breadcrumbs>
        <GroupDetailsName group={group} />
      </div>
      <GroupOverviewTabs group={group} />
    </>
  );
}

const GroupDetailsName = ({ group }: { group: GroupDetail }) => {
  const { tenantAdmin } = useViewer();
  const rename = useRenameGroup(group.id);
  const [renaming, setRenaming] = useState(false);
  const canRename =
    tenantAdmin && !isAllGroup(group) && (group.issued || "api") === "api";

  return (
    <div className={"w-full min-w-0"}>
      <h1 className={"flex items-center gap-3 w-full min-w-0"}>
        <GroupBadgeIcon
          id={group.id}
          issued={group.issued as Group["issued"]}
          size={20}
        />
        <span className={"min-w-0 break-words"}>{group.name}</span>
        {canRename && (
          <button
            type={"button"}
            aria-label={"Rename Group"}
            className={
              "flex h-8 w-8 shrink-0 items-center justify-center gap-2 text-nb-gray-300 dark:text-neutral-300 hover:text-nb-gray-100 dark:hover:text-neutral-100 transition-all hover:bg-nb-gray-800/60 rounded-md cursor-pointer"
            }
            onClick={() => setRenaming(true)}
          >
            <PencilIcon size={16} />
          </button>
        )}
        <CircleIcon
          size={10}
          active={groupInUse(group)}
          inactiveDot={"gray"}
          className={"shrink-0"}
        />
      </h1>
      {renaming && (
        <EditGroupNameModal
          initialName={group.name}
          open={renaming}
          onOpenChange={setRenaming}
          isSaving={rename.isPending}
          onSave={async (name) => {
            await rename.mutateAsync(name);
            setRenaming(false);
          }}
        />
      )}
    </div>
  );
};

const GROUP_TAB_KEYS = GROUP_TABS.map((t) => t.key);

const GroupOverviewTabs = ({ group }: { group: GroupDetail }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { tenantAdmin } = useViewer();
  const defaultTab = defaultGroupTab(group);
  const tabParam = searchParams.get("tab") as GroupTab | null;
  const tab =
    tabParam && GROUP_TAB_KEYS.includes(tabParam) ? tabParam : defaultTab;
  const canManage = tenantAdmin && !isAllGroup(group);

  const selectTab = (value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value === defaultTab) next.delete("tab");
    else next.set("tab", value);
    setSearchParams(next, { replace: true });
  };

  return (
    <Tabs
      onValueChange={selectTab}
      value={tab}
      className={"pt-2 pb-0 mb-0"}
    >
      <TabsList justify={"start"} className={"px-4 sm:px-6 md:px-8"}>
        {GROUP_TABS.map((t) => (
          <TabsTrigger
            key={t.key}
            value={t.key}
            data-testid={`group-tab-${t.key}`}
          >
            {GROUP_TAB_ICONS[t.key](
              12,
              "fill-nb-gray-500 group-data-[state=active]/trigger:fill-netbird transition-all",
            )}
            {singularize(t.label, group[t.countKey], true)}
          </TabsTrigger>
        ))}
      </TabsList>

      <TabsContent value={"users"} className={"pb-8"}>
        <GroupUsersSection group={group} canManage={canManage} />
      </TabsContent>

      <TabsContent value={"peers"} className={"pb-8"}>
        <GroupPeersSection group={group} canManage={canManage} />
      </TabsContent>

      <TabsContent value={"policies"} className={"pb-8"}>
        <GroupPoliciesSection group={group} canManage={canManage} />
      </TabsContent>

      <TabsContent value={"resources"} className={"pb-8"}>
        <GroupResourcesSection group={group} canCreate={tenantAdmin} />
      </TabsContent>

      <TabsContent value={"routes"} className={"pb-8"}>
        <GroupRoutesSection group={group} />
      </TabsContent>

      <TabsContent value={"nameservers"} className={"pb-8"}>
        <GroupNameserversSection group={group} />
      </TabsContent>

      <TabsContent value={"zones"} className={"pb-8"}>
        <GroupZonesSection group={group} />
      </TabsContent>

      <TabsContent value={"setup-keys"} className={"pb-8"}>
        <GroupSetupKeysSection group={group} canCreate={tenantAdmin} />
      </TabsContent>
    </Tabs>
  );
};

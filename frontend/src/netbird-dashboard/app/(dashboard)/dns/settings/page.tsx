// Modified by netbird-control on 2026-12-18. See NOTICE.md.
"use client";

import Button from "@nb/components/Button";
import Card from "@nb/components/Card";
import HelpText from "@nb/components/HelpText";
import InlineLink from "@nb/components/InlineLink";
import { Label } from "@nb/components/Label";
import { notify } from "@nb/components/Notification";
import Paragraph from "@nb/components/Paragraph";
import { PeerGroupSelector } from "@nb/components/PeerGroupSelector";
import { RestrictedAccess } from "@nb/components/ui/RestrictedAccess";
import useFetchApi, { useApiCall } from "@nb/utils/api";
import { ExternalLinkIcon } from "lucide-react";
import React from "react";
import Skeleton from "react-loading-skeleton";
import { useSWRConfig } from "swr";
import { usePermissions } from "@nb/contexts/PermissionsProvider";
import { useHasChanges } from "@nb/hooks/useHasChanges";
import { Group } from "@nb/interfaces/Group";
import { NameserverSettings } from "@nb/interfaces/NameserverSettings";
import PageContainer from "@nb/layouts/PageContainer";
import useGroupHelper from "@nb/modules/groups/useGroupHelper";
import { useGroupIdsToGroups } from "@nb/modules/groups/useGroupIdsToGroups";

export default function NameServerSettings() {
  const { permission } = usePermissions();

  const { data: settings, isLoading } =
    useFetchApi<NameserverSettings>("/dns/settings");

  const initialDNSGroups = useGroupIdsToGroups(
    settings?.disabled_management_groups,
  );

  return (
    <PageContainer>
      <div className={"p-default py-6"}>
        <h1>DNS Settings</h1>
        <Paragraph>
          {"Manage your account's DNS settings."}{" "}
          <InlineLink
            href={"https://docs.netbird.io/how-to/manage-dns-in-your-network"}
            target={"_blank"}
          >
            Learn more
            <ExternalLinkIcon size={12} />
          </InlineLink>
        </Paragraph>
        <RestrictedAccess page={"DNS Settings"} hasAccess={permission.dns.read}>
          {!isLoading && initialDNSGroups !== undefined ? (
            <SettingDisabledManagementGroups initialGroups={initialDNSGroups} />
          ) : (
            <div>
              <Skeleton
                width={"100%"}
                className={"mt-8 max-w-xl"}
                height={240}
              />
            </div>
          )}
        </RestrictedAccess>
      </div>
    </PageContainer>
  );
}

const SettingDisabledManagementGroups = ({
  initialGroups,
}: {
  initialGroups: Group[];
}) => {
  const settingRequest = useApiCall<NameserverSettings>("/dns/settings");
  const { mutate } = useSWRConfig();
  const { permission } = usePermissions();

  const [selectedGroups, setSelectedGroups, { save: saveGroups }] =
    useGroupHelper({
      initial: initialGroups,
    });

  const { hasChanges, updateRef: updateChangesRef } = useHasChanges([
    selectedGroups,
  ]);

  const saveSettings = async () => {
    const savedGroups = await saveGroups();
    notify({
      title: "DNS Settings",
      description: "Settings saved successfully.",
      promise: settingRequest
        .put({
          disabled_management_groups: savedGroups.map((g) => g.id),
        })
        .then(() => {
          mutate("/dns/settings");
          updateChangesRef([selectedGroups]);
        }),
      loadingMessage: "Saving the settings...",
    });
  };

  return (
    <Card className={"mt-8 max-w-xl"}>
      <div className={"px-8 py-8"}>
        <Label>Disable DNS management for these groups</Label>
        <HelpText>
          Peers in these groups will require manual domain name resolution
        </HelpText>
        <PeerGroupSelector
          data-testid={"dns-groups-selector"}
          onChange={setSelectedGroups}
          values={selectedGroups}
          disabled={!permission.dns.update}
        />
      </div>
      <div
        className={
          "flex justify-end bg-nb-gray-900/20 border-t border-nb-gray-900 px-8 py-5"
        }
      >
        <Button
          variant={"primary"}
          size={"sm"}
          onClick={saveSettings}
          disabled={!hasChanges || !permission.dns.update}
          data-testid={"save-changes"}
        >
          Save Changes
        </Button>
      </div>
    </Card>
  );
};

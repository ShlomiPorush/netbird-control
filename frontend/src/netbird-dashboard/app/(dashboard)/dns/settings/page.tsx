// Modified by netbird-control on 2026-12-18. See NOTICE.md.
"use client";

import Button from "@nb/components/Button";
import Card from "@nb/components/Card";
import HelpText from "@nb/components/HelpText";
import InlineLink from "@nb/components/InlineLink";
import { Label } from "@nb/components/Label";
import Paragraph from "@nb/components/Paragraph";
import { PeerGroupSelector } from "@nb/components/PeerGroupSelector";
import { ExternalLinkIcon, RefreshCcw } from "lucide-react";
import { useState } from "react";
import Skeleton from "react-loading-skeleton";
import { useHasChanges } from "@nb/hooks/useHasChanges";
import { useGroupIdPicker } from "@/components/dns/groupPicker";
import { useSaveDnsSettings } from "@/lib/mutations";
import { useDnsSettings } from "@/lib/queries";

export default function NameServerSettings() {
  const { data: settings, error, refetch } = useDnsSettings();

  return (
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
      {settings ? (
        <SettingDisabledManagementGroups
          key={(settings.disabled_management_groups ?? []).join(",")}
          initialGroupIds={settings.disabled_management_groups ?? []}
        />
      ) : error ? (
        <Card className={"mt-8 max-w-xl"}>
          <div className={"px-8 py-8"}>
            <Label>{"Couldn't Load the DNS Settings"}</Label>
            <HelpText>{error.message}</HelpText>
            <Button
              variant={"primary"}
              size={"sm"}
              className={"mt-2"}
              onClick={() => {
                refetch().catch(() => undefined);
              }}
            >
              <RefreshCcw size={14} />
              Refresh
            </Button>
          </div>
        </Card>
      ) : (
        <div>
          <Skeleton width={"100%"} className={"mt-8 max-w-xl"} height={240} />
        </div>
      )}
    </div>
  );
}

const SettingDisabledManagementGroups = ({
  initialGroupIds,
}: {
  initialGroupIds: string[];
}) => {
  const save = useSaveDnsSettings();
  const [groupIds, setGroupIds] = useState(initialGroupIds);
  const groupPicker = useGroupIdPicker(groupIds, setGroupIds);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const { hasChanges, updateRef: updateChangesRef } = useHasChanges([
    groupIds,
  ]);

  const saveSettings = async () => {
    setError("");
    setSaved(false);
    try {
      await save.mutateAsync({ disabled_management_groups: groupIds });
      updateChangesRef([groupIds]);
      setSaved(true);
    } catch (e) {
      setError((e as Error).message);
    }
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
          groups={groupPicker.groups}
          onChange={groupPicker.onChange}
          values={groupPicker.values}
        />
        {error && (
          <p className={"mt-3 text-sm text-red-500"} role={"alert"}>
            {error}
          </p>
        )}
      </div>
      <div
        className={
          "flex items-center justify-end gap-3 bg-nb-gray-900/20 border-t border-nb-gray-900 px-8 py-5"
        }
      >
        {saved && !hasChanges && (
          <span className={"text-sm text-nb-gray-300"} role={"status"}>
            Settings saved.
          </span>
        )}
        <Button
          variant={"primary"}
          size={"sm"}
          onClick={() => void saveSettings()}
          disabled={!hasChanges || save.isPending}
          data-testid={"save-changes"}
        >
          Save Changes
        </Button>
      </div>
    </Card>
  );
};

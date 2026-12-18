// Modified by netbird-control on 2026-12-18. See NOTICE.md.
import MultipleGroups, {
  TransparentEditIconButton,
} from "@nb/components/ui/MultipleGroups";
import { cn } from "@nb/utils/helpers";
import * as React from "react";
import { useGroups } from "@nb/contexts/GroupsProvider";
import { usePermissions } from "@nb/contexts/PermissionsProvider";
import { Group } from "@nb/interfaces/Group";
import { NameserverGroup } from "@nb/interfaces/Nameserver";

type Props = {
  ns: NameserverGroup;
};

export default function NameserverDistributionGroupsCell({ ns }: Props) {
  const { groups } = useGroups();
  const { permission } = usePermissions();
  const canUpdate = permission?.nameservers?.update;

  const allGroups = ns.groups
    .map((group) => {
      return groups?.find((g) => g.id == group);
    })
    .filter((g) => g != undefined) as Group[];

  return (
    <div className={cn("flex items-center gap-1", canUpdate && "group")}>
      <MultipleGroups
        groups={allGroups}
        trailing={canUpdate && <TransparentEditIconButton />}
      />
    </div>
  );
}

// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import MultipleGroups, {
  TransparentEditIconButton,
} from "@nb/components/ui/MultipleGroups";
import { cn } from "@nb/utils/helpers";
import React, { useMemo } from "react";
import { usePermissions } from "@nb/contexts/PermissionsProvider";
import { Group } from "@nb/interfaces/Group";
import { Policy } from "@nb/interfaces/Policy";
import { AccessControlResourceCell } from "@nb/modules/access-control/table/AccessControlResourceCell";
import EmptyRow from "@nb/modules/common-table-rows/EmptyRow";

type Props = {
  policy: Policy;
};

export default function AccessControlDestinationsCell({
  policy,
}: Readonly<Props>) {
  const { permission } = usePermissions();
  const canUpdate = permission?.policies?.update;

  const firstRule = useMemo(() => {
    if (policy.rules.length > 0) return policy.rules[0];
    return undefined;
  }, [policy]);

  if (firstRule?.destinationResource) {
    return (
      <AccessControlResourceCell resource={firstRule.destinationResource} />
    );
  }

  return firstRule ? (
    <div className={cn("flex items-center gap-1", canUpdate && "group")}>
      <MultipleGroups groups={firstRule.destinations as Group[]} countOnly />
      {canUpdate && <TransparentEditIconButton />}
    </div>
  ) : (
    <EmptyRow />
  );
}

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
  hideEdit?: boolean;
  disableRedirect?: boolean;
};

export default function AccessControlSourcesCell({
  policy,
  hideEdit = false,
  disableRedirect = false,
}: Props) {
  const { permission } = usePermissions();
  const canUpdate = permission?.policies?.update;

  const firstRule = useMemo(() => {
    if (policy.rules.length > 0) return policy.rules[0];
    return undefined;
  }, [policy]);

  if (firstRule?.sourceResource) {
    return <AccessControlResourceCell resource={firstRule.sourceResource} />;
  }

  return firstRule ? (
    <div
      className={cn(
        "flex items-center gap-1",
        canUpdate && !hideEdit && "group",
      )}
    >
      <MultipleGroups
        groups={firstRule.sources as Group[]}
        showUsers={firstRule.protocol === "netbird-ssh"}
        disableRedirect={disableRedirect}
        countOnly
      />
      {canUpdate && !hideEdit && <TransparentEditIconButton />}
    </div>
  ) : (
    <EmptyRow />
  );
}

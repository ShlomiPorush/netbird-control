// Modified by netbird-control on 2026-12-18. See NOTICE.md.
import MultipleGroups, {
  TransparentEditIconButton,
} from "@nb/components/ui/MultipleGroups";
import { cn } from "@nb/utils/helpers";
import { NameserverGroup } from "@nb/interfaces/Nameserver";
import { groupsForIds, useGroupOptions } from "@/components/dns/groupPicker";

type Props = {
  ns: NameserverGroup;
};

export default function NameserverDistributionGroupsCell({ ns }: Props) {
  const groups = useGroupOptions();
  const allGroups = groupsForIds(ns.groups ?? [], groups);

  return (
    <div className={cn("flex items-center gap-1", "group")}>
      <MultipleGroups
        groups={allGroups}
        trailing={<TransparentEditIconButton />}
      />
    </div>
  );
}

// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import MultipleGroups, {
  TransparentEditIconButton,
} from "@nb/components/ui/MultipleGroups";
import { cn } from "@nb/utils/helpers";
import type { PolicyRow } from "@/components/policies/policyRules";

type Props = {
  row: PolicyRow;
  hideEdit?: boolean;
};

export default function AccessControlSourcesCell({
  row,
  hideEdit = false,
}: Props) {
  if (row.sources.length === 0)
    return <span className={"text-xs italic text-nb-gray-400"}>All</span>;

  return (
    <div
      className={cn("flex items-center gap-1", !hideEdit && "group")}
    >
      <MultipleGroups
        groups={row.sources}
        redirectGroupTab={"peers"}
        countOnly
        linkSingleGroup
      />
      {!hideEdit && <TransparentEditIconButton />}
    </div>
  );
}

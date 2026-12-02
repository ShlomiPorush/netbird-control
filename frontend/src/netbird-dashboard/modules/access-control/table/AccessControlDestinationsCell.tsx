// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Badge from "@nb/components/Badge";
import MultipleGroups, {
  TransparentEditIconButton,
} from "@nb/components/ui/MultipleGroups";
import { cn } from "@nb/utils/helpers";
import { Layers3 } from "lucide-react";
import EmptyRow from "@nb/modules/common-table-rows/EmptyRow";
import type { PolicyRow } from "@/components/policies/policyRules";

type Props = {
  row: PolicyRow;
  hideEdit?: boolean;
};

export default function AccessControlDestinationsCell({
  row,
  hideEdit = false,
}: Readonly<Props>) {
  if (row.destinationResources.length > 0) {
    return (
      <div className={"flex items-center gap-1.5 flex-wrap"}>
        {row.destinationResources.map((resource) => (
          <Badge
            key={resource.id}
            variant={"gray"}
            className={"gap-1.5 max-w-[220px]"}
          >
            <Layers3 size={12} className={"shrink-0"} />
            <span className={"truncate"}>{resource.name || resource.id}</span>
          </Badge>
        ))}
      </div>
    );
  }

  if (row.destinations.length === 0) return <EmptyRow />;

  return (
    <div
      className={cn("flex items-center gap-1", !hideEdit && "group")}
    >
      <MultipleGroups
        groups={row.destinations}
        redirectGroupTab={"resources"}
        countOnly
        linkSingleGroup
      />
      {!hideEdit && <TransparentEditIconButton />}
    </div>
  );
}

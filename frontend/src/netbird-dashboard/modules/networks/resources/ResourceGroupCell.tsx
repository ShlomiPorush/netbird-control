// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Badge from "@nb/components/Badge";
import MultipleGroups, {
  TransparentEditIconButton,
} from "@nb/components/ui/MultipleGroups";
import { IconCirclePlus } from "@tabler/icons-react";
import EmptyRow from "@nb/modules/common-table-rows/EmptyRow";
import type { Resource } from "@/lib/types";

type Props = {
  resource: Resource;
  canOpenGroup: boolean;
  onEdit?: () => void;
};
export const ResourceGroupCell = ({ resource, canOpenGroup, onEdit }: Props) => {
  const groups = resource.groups || [];

  if (!groups.length && !onEdit) return <EmptyRow />;

  return (
    <div
      role={onEdit ? "button" : undefined}
      tabIndex={onEdit ? 0 : undefined}
      className={"flex cursor-pointer items-center gap-1 group w-fit"}
      onClick={(e) => {
        e.stopPropagation();
        onEdit?.();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target === e.currentTarget) onEdit?.();
      }}
    >
      {groups.length ? (
        <>
          <MultipleGroups
            groups={groups}
            redirectGroupTab={"resources"}
            disableRedirect={!canOpenGroup}
            countOnly={true}
          />
          {onEdit && <TransparentEditIconButton />}
        </>
      ) : (
        <Badge variant={"gray"} useHover={true}>
          <IconCirclePlus size={14} />
          Add
        </Badge>
      )}
    </div>
  );
};

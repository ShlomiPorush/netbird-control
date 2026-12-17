// Modified by netbird-control on 2026-12-17. See NOTICE.md.
import DescriptionWithTooltip, {
  NameDescriptionStrut,
} from "@nb/components/ui/DescriptionWithTooltip";
import TextWithTooltip from "@nb/components/ui/TextWithTooltip";
import { cn } from "@nb/utils/helpers";
import { GlobeIcon, NetworkIcon, WorkflowIcon } from "lucide-react";
import type { Resource } from "@/lib/types";

type Props = {
  resource: Resource;
  onEdit?: () => void;
  fluid?: boolean;
};

export function ResourceTypeIcon({ type }: { type?: string }) {
  if (type === "domain") return <GlobeIcon size={15} />;
  if (type === "subnet") return <NetworkIcon size={15} />;
  return <WorkflowIcon size={15} />;
}

export default function ResourceNameCell({
  resource,
  onEdit,
  fluid = false,
}: Readonly<Props>) {
  return (
    <button
      className={cn(
        "flex gap-4 items-center group text-left",
        fluid && "min-w-0 max-w-full",
        !onEdit && "cursor-default",
      )}
      onClick={(e) => {
        if (!onEdit) return;
        e.stopPropagation();
        onEdit();
      }}
    >
      <div
        className={cn(
          "flex items-center justify-center rounded-md h-[38px] w-[38px] shrink-0 bg-nb-gray-900 transition-all",
          onEdit && "group-hover:bg-nb-gray-800",
        )}
      >
        <ResourceTypeIcon type={resource.type} />
      </div>
      <NameDescriptionStrut className={"-ml-4"} />
      <div
        className={cn(
          "flex flex-col gap-0 text-nb-gray-300 dark:text-neutral-300  font-light truncate",
          fluid && "min-w-0",
          onEdit &&
            "group-hover:text-nb-gray-100 dark:group-hover:text-neutral-100",
        )}
      >
        <TextWithTooltip
          text={resource.name || resource.id}
          maxChars={25}
          fluid={fluid}
          className={"font-normal"}
        />
        <DescriptionWithTooltip
          maxChars={25}
          fluid={fluid}
          className={cn("font-normal")}
          text={resource.description}
        />
      </div>
    </button>
  );
}

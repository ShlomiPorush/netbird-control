// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@nb/components/DropdownMenu";
import {
  CopyIcon,
  MoreVertical,
  PowerIcon,
  SquarePenIcon,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import type { ResourceRowActions } from "@/components/networks/resourceActions";
import type { Resource } from "@/lib/types";

type Props = {
  resource: Resource;
  actions: ResourceRowActions;
};
export const ResourceActionCell = ({ resource, actions }: Props) => {
  const [open, setOpen] = useState(false);
  const { onEdit, onDuplicate, duplicateDisabled, onToggle, onDelete } = actions;

  if (!onEdit && !onDuplicate && !onToggle && !onDelete) return null;

  const run = (action: () => void) => {
    setOpen(false);
    action();
  };

  return (
    <div className={"flex justify-end"}>
      <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger
          asChild={true}
          onClick={(e) => {
            e.stopPropagation();
            e.preventDefault();
          }}
        >
          <Button
            variant={"secondary"}
            className={"!px-3"}
            aria-label={`Actions for ${resource.name || resource.id}`}
          >
            <MoreVertical size={16} className={"shrink-0"} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-auto" align="end">
          {onEdit && (
            <DropdownMenuItem onClick={() => run(() => onEdit(resource, "resource"))}>
              <div className={"flex gap-3 items-center"}>
                <SquarePenIcon size={14} className={"shrink-0"} />
                Edit
              </div>
            </DropdownMenuItem>
          )}
          {onDuplicate && (
            <DropdownMenuItem
              disabled={!!duplicateDisabled}
              onClick={() => run(() => onDuplicate(resource))}
            >
              <div className={"flex gap-3 items-start"}>
                <CopyIcon size={14} className={"shrink-0 relative top-[3px]"} />
                <div className={"flex flex-col"}>
                  Duplicate
                  {duplicateDisabled && (
                    <span className={"text-xs text-nb-gray-400 max-w-[200px]"}>
                      {duplicateDisabled}
                    </span>
                  )}
                </div>
              </div>
            </DropdownMenuItem>
          )}
          {onToggle && (
            <DropdownMenuItem onClick={() => run(() => onToggle(resource))}>
              <div className={"flex gap-3 items-center"}>
                <PowerIcon size={14} className={"shrink-0"} />
                {resource.enabled === false ? "Enable" : "Disable"}
              </div>
            </DropdownMenuItem>
          )}
          {onDelete && (
            <>
              {(onEdit || onDuplicate || onToggle) && <DropdownMenuSeparator />}
              <DropdownMenuItem
                onClick={() => run(() => onDelete(resource))}
                variant={"danger"}
              >
                <div className={"flex gap-3 items-center"}>
                  <Trash2 size={14} className={"shrink-0"} />
                  Delete
                </div>
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
};

// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Badge from "@nb/components/Badge";
import Button from "@nb/components/Button";
import FullTooltip from "@nb/components/FullTooltip";
import { Settings, ShieldIcon, ShieldOff, SquarePenIcon } from "lucide-react";
import { useState } from "react";
import CircleIcon from "@nb/assets/icons/CircleIcon";
import { cn } from "@nb/utils/helpers";
import type { Resource } from "@/lib/types";

type Props = {
  resource: Resource;
  unknown?: boolean;
  onConfigure?: () => void;
};
export const ResourcePolicyCell = ({ resource, unknown, onConfigure }: Props) => {
  const [tooltipOpen, setTooltipOpen] = useState(false);
  const resourcePolicies = resource.policies || [];
  const policyCount = resourcePolicies.length;
  const enabledCount = resourcePolicies.filter((p) => p.enabled !== false).length;

  if (unknown) {
    return (
      <span className={"text-xs text-nb-gray-400"} title={"Policies couldn't be loaded"}>
        -
      </span>
    );
  }

  const configure = () => {
    setTooltipOpen(false);
    onConfigure?.();
  };

  const policyBadge = (
    <Badge
      variant={"gray"}
      useHover={false}
      className={cn(
        "!h-[34px] !px-2 min-w-[50px] transition-all",
        onConfigure
          ? "cursor-pointer !rounded-r-none !border-r-0 hover:bg-nb-gray-930 dark:hover:bg-nb-gray-930"
          : "cursor-default",
      )}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        configure();
      }}
    >
      {policyCount > 0 ? (
        <ShieldIcon
          size={12}
          className={cn(
            enabledCount > 0 ? "text-green-500" : "text-nb-gray-400",
          )}
        />
      ) : (
        <ShieldOff size={12} className="text-red-500" />
      )}
      <span className={"font-medium text-xs"}>{policyCount}</span>
    </Badge>
  );

  return (
    <div className={"flex"} onClick={(e) => e.stopPropagation()}>
      <div className={"flex items-center"}>
        {policyCount > 0 ? (
          <FullTooltip
            contentClassName={"p-0"}
            delayDuration={200}
            skipDelayDuration={200}
            customOpen={tooltipOpen}
            customOnOpenChange={setTooltipOpen}
            className={"border-nb-gray-800"}
            content={
              <div className={"text-xs flex flex-col p-1"}>
                {resourcePolicies.map((policy) => (
                  <button
                    key={policy.id}
                    className={cn(
                      "m-0 pl-3 py-2.5 leading-none flex justify-between group rounded-md",
                      onConfigure ? "hover:bg-nb-gray-900" : "cursor-default",
                    )}
                    onClick={configure}
                  >
                    <div
                      className={
                        " flex items-center gap-2 leading-none font-medium text-nb-gray-300 group-hover:text-nb-gray-200 whitespace-nowrap"
                      }
                    >
                      <CircleIcon
                        size={8}
                        active={policy.enabled !== false}
                        className={"shrink-0"}
                      />
                      {policy.name || policy.id}
                    </div>

                    <div
                      className={cn(
                        "text-nb-gray-300 px-2 ml-4 uppercase font-mono opacity-0",
                        onConfigure && "group-hover:opacity-100",
                      )}
                    >
                      <SquarePenIcon size={12} />
                    </div>
                  </button>
                ))}
              </div>
            }
            interactive={true}
            align={"start"}
            alignOffset={0}
            sideOffset={14}
          >
            {policyBadge}
          </FullTooltip>
        ) : (
          policyBadge
        )}

        {onConfigure && (
          <Button
            size={"xs"}
            variant={"secondary"}
            className={"!rounded-l-none !px-2 !h-[34px]"}
            onClick={(e) => {
              e.stopPropagation();
              configure();
            }}
            aria-label="Configure policies"
          >
            <Settings size={12} />
          </Button>
        )}
      </div>
    </div>
  );
};

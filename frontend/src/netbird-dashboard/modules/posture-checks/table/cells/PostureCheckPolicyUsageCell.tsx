// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Badge from "@nb/components/Badge";
import Button from "@nb/components/Button";
import FullTooltip from "@nb/components/FullTooltip";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@nb/components/Popover";
import { cn } from "@nb/utils/helpers";
import { ArrowUpRightIcon, ShieldIcon, SquarePenIcon } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import CircleIcon from "@nb/assets/icons/CircleIcon";
import type { PostureCheckRow } from "@/components/posture-checks/postureCheckRows";
import type { Policy } from "@/lib/types";
import { useTapInsteadOfHover } from "@/lib/useTapInsteadOfHover";

type Props = {
  check: PostureCheckRow;
  onOpenPolicy: (policy: Policy) => void;
};

export const PostureCheckPolicyUsageCell = ({ check, onOpenPolicy }: Props) => {
  const navigate = useNavigate();
  const tap = useTapInsteadOfHover();
  const [tooltipOpen, setTooltipOpen] = useState(false);
  const policyCount = check.policies.length;

  const list = (
    <div className={"text-xs flex flex-col p-1"} data-testid={"posture-usage-list"}>
      {check.policies.map((policy) => (
        <button
          type={"button"}
          key={policy.id}
          className={
            "m-0 pl-3 py-2.5 leading-none flex justify-between group hover:bg-nb-gray-900 rounded-md"
          }
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setTooltipOpen(false);
            onOpenPolicy(policy);
          }}
        >
          <div
            className={
              " flex items-center gap-2 leading-none font-medium text-nb-gray-300 group-hover:text-nb-gray-200 whitespace-nowrap"
            }
          >
            <CircleIcon
              size={8}
              active={!!policy.enabled}
              className={"shrink-0"}
            />
            {policy.name || policy.id}
          </div>

          <div
            className={cn(
              "text-nb-gray-300 px-2 ml-4 uppercase font-mono group-hover:opacity-100",
              tap ? "opacity-100" : "opacity-0",
            )}
          >
            <SquarePenIcon size={12} />
          </div>
        </button>
      ))}
    </div>
  );

  const badge = (
    <Badge
      variant={"gray"}
      useHover={false}
      className={"select-none hover:bg-nb-gray-910 dark:hover:bg-nb-gray-910"}
      aria-label={`Policies using ${check.name}`}
      data-testid={"posture-usage-badge"}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!tooltipOpen) setTooltipOpen(true);
      }}
    >
      <ShieldIcon size={14} className={"text-green-500"} />
      <div>
        <span className={"font-medium text-xs"}>{policyCount}</span>
      </div>
    </Badge>
  );

  return (
    <div className={cn("flex gap-4 items-center")} onClick={(e) => e.stopPropagation()}>
      {policyCount > 0 &&
        (tap ? (
          <Popover open={tooltipOpen} onOpenChange={setTooltipOpen}>
            <PopoverTrigger asChild={true}>
              <span className={"inline-flex"}>{badge}</span>
            </PopoverTrigger>
            <PopoverContent
              align={"start"}
              className={"w-auto max-w-[90vw] p-0"}
            >
              {list}
            </PopoverContent>
          </Popover>
        ) : (
          <FullTooltip
            contentClassName={"p-0"}
            delayDuration={200}
            skipDelayDuration={200}
            customOpen={tooltipOpen}
            customOnOpenChange={setTooltipOpen}
            className={"border-nb-gray-800"}
            content={list}
            interactive={true}
            align={"start"}
            alignOffset={0}
            sideOffset={14}
          >
            {badge}
          </FullTooltip>
        ))}
      <FullTooltip
        content={
          <div className={"text-xs max-w-[260px]"}>
            To assign this posture check to your policies, visit the Policies
            page.
          </div>
        }
        interactive={false}
      >
        <Button
          size={"xs"}
          variant={"secondary"}
          className={"min-w-[130px]"}
          onClick={() => navigate("/policies")}
        >
          <>
            Go to Policies
            <ArrowUpRightIcon size={12} />
          </>
        </Button>
      </FullTooltip>
    </div>
  );
};

// Modified by netbird-control on 2026-12-03. See NOTICE.md.
import Badge from "@nb/components/Badge";
import Button from "@nb/components/Button";
import { cn } from "@nb/utils/helpers";
import { CircleAlertIcon, CreditCardIcon } from "lucide-react";
import EmptyRow from "@nb/modules/common-table-rows/EmptyRow";
import { planCellState, type PlanDot, type TenantPlan } from "@/lib/mspTenants";

type Props = {
  status: string;
  plan?: TenantPlan | null;
  onUpgrade?: () => void;
};

const DOT_CLASSES: Record<PlanDot, string> = {
  netbird: "bg-netbird",
  sky: "bg-sky-500",
  gray: "bg-nb-gray-500",
  purple: "bg-purple-400",
};

export const TenantPlanCell = ({ status, plan, onUpgrade }: Props) => {
  const state = planCellState(status, plan);

  if (state.kind === "none") return <EmptyRow />;

  if (state.kind === "expired")
    return (
      <div className={"flex gap-3 items-center"}>
        <Badge variant={"yellow"} className={"h-[32px] whitespace-nowrap"}>
          <CircleAlertIcon size={12} />
          Trial Expired
        </Badge>
        {onUpgrade && (
          <Button
            size={"xs"}
            variant={"secondary"}
            className={"h-[32px] whitespace-nowrap"}
            onClick={onUpgrade}
          >
            <CreditCardIcon size={12} />
            Upgrade Plan
          </Button>
        )}
      </div>
    );

  return (
    <div
      className={cn(
        "flex gap-2.5 items-center text-nb-gray-300 text-sm pr-5 whitespace-nowrap",
      )}
    >
      <span
        className={cn("h-2 w-2 rounded-full shrink-0", DOT_CLASSES[state.dot])}
      ></span>
      <span>
        {state.label}
        {state.suffix}
      </span>
    </div>
  );
};

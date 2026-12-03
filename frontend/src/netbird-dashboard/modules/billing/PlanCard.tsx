// Modified by netbird-control on 2026-12-03. See NOTICE.md.
import Button from "@nb/components/Button";
import FullTooltip from "@nb/components/FullTooltip";
import {
  Check,
  Loader2,
  MonitorSmartphoneIcon,
  UsersIcon,
} from "lucide-react";
import { PlanTier } from "@nb/interfaces/Subscription";
import { PlanIcon } from "@nb/modules/billing/PlanIcon";
import {
  formatPlanPrice,
  planButtonLabel,
  PLAN_TAB_WORDS,
  type PlanButtonWords,
} from "@/lib/mspTenants";
import type { MspBillingPlan } from "@/lib/types";

type Props = {
  currentPlan?: MspBillingPlan;
  plan: MspBillingPlan;
  currency: string;
  isSubscribing: boolean;
  disabled: boolean;
  onClick: (plan: MspBillingPlan) => void;
  buttonText?: PlanButtonWords;
};

export const PlanCard = ({
  plan,
  currency,
  currentPlan,
  isSubscribing,
  disabled,
  onClick,
  buttonText = PLAN_TAB_WORDS,
}: Props) => {
  const isCurrent =
    !!currentPlan &&
    String(currentPlan.tier).toLowerCase() === String(plan.tier).toLowerCase();

  const planButtonVariant = () => {
    if (String(plan.tier).toLowerCase() === PlanTier.TEAM) return "input";
    if (isCurrent) return "input";
    return "primary";
  };

  return (
    <div
      key={plan.name}
      className={
        "w-full bg-white dark:bg-nb-gray-930/70 border border-nb-gray-900/70 rounded-md max-w-2xl p-5 flex flex-col justify-between"
      }
      data-testid={`plan-card-${plan.tier}`}
    >
      <div>
        <div className={"flex items-center text-sm gap-3"}>
          <PlanIcon name={plan.name} />
          <div className={"min-w-0"}>
            <div className={"font-medium text-base flex gap-2 items-center"}>
              {plan.name}
            </div>
            {plan.description && (
              <FullTooltip
                content={
                  <div className={"text-xs max-w-xs"}>{plan.description}</div>
                }
                interactive={false}
                className={"min-w-0 flex"}
              >
                <div
                  className={
                    "text-nb-gray-400 whitespace-nowrap truncate font-normal hover:text-nb-gray-400/80 transition-all"
                  }
                >
                  {plan.description}
                </div>
              </FullTooltip>
            )}
          </div>
        </div>

        <div className="flex items-center text-neutral-900 dark:text-white mt-3">
          <p className="text-2xl font-bold text-neutral-900">
            {plan.priceMonthly != null
              ? formatPlanPrice(plan.priceMonthly, currency)
              : "-"}
          </p>
          <div className="flex flex-col text-sm font-normal ml-2 relative top-0.5 text-nb-gray-300">
            <span>per user / month</span>
          </div>
        </div>

        <div className={"mt-4 text-sm flex-col gap-1 flex"}>
          <div className={"flex gap-2 items-center text-netbird"}>
            <UsersIcon size={16} />
            <span className={"text-nb-gray-200"}> Unlimited Users</span>
          </div>
          <div className={"flex gap-2 items-center text-netbird"}>
            <MonitorSmartphoneIcon size={16} />
            <span className={"text-nb-gray-200"}>
              {" "}
              100 machines + 10 per user
            </span>
          </div>
        </div>
        {plan.features && (
          <ul className="flex flex-col gap-1.5 mt-4 mb-5">
            {plan.features.map((feature, index) => (
              <li
                key={index}
                className="flex items-center gap-2 text-sm text-nb-gray-200"
              >
                <Check size={16} className={"text-netbird shrink-0"} />
                {feature}
              </li>
            ))}
          </ul>
        )}
      </div>

      <Button
        disabled={isCurrent || disabled || !plan.priceId}
        variant={planButtonVariant()}
        size={"xs"}
        className={"w-full disabled:opacity-50"}
        onClick={() => onClick(plan)}
        data-testid={`plan-button-${plan.tier}`}
      >
        {isSubscribing && (
          <span className={"flex items-center justify-center animate-spin"}>
            <Loader2 size={14} className={""} />
          </span>
        )}
        {planButtonLabel(plan, currentPlan, buttonText)}
      </Button>
    </div>
  );
};

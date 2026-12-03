// Modified by netbird-control on 2026-12-03. See NOTICE.md.
import Badge from "@nb/components/Badge";
import Button from "@nb/components/Button";
import { cn } from "@nb/utils/helpers";
import { CircleAlertIcon, CreditCardIcon } from "lucide-react";
import * as React from "react";
import Skeleton from "react-loading-skeleton";
import { useTenants } from "@nb/cloud/msp/contexts/TenantsProvider";
import { useTenantPlan } from "@nb/cloud/msp/hooks/useTenantPlan";
import { Tenant, TenantStatus } from "@nb/cloud/msp/interfaces/Tenant";
import { PlanTier } from "@nb/interfaces/Subscription";
import EmptyRow from "@nb/modules/common-table-rows/EmptyRow";

type Props = {
  tenant: Tenant;
};

export const TenantPlanCell = ({ tenant }: Props) => {
  const { openEditTenantModal } = useTenants();

  const { currentPlanTier, isLoading, trialDaysRemaining, isTrialExpired } =
    useTenantPlan({
      tenant,
    });

  const isInvited = tenant.status === TenantStatus.Invited;
  const isExisting = tenant.status === TenantStatus.Existing;

  if (isInvited || isExisting) return <EmptyRow />;

  if (isLoading || !currentPlanTier)
    return <Skeleton width={100} height={20} />;

  if (isTrialExpired)
    return (
      <div className={"flex gap-3 items-center"}>
        <Badge variant={"yellow"} className={"h-[32px]"}>
          <CircleAlertIcon size={12} />
          Trial Expired
        </Badge>
        <Button
          size={"xs"}
          variant={"secondary"}
          className={"h-[32px]"}
          onClick={() => openEditTenantModal(tenant, "plan")}
        >
          <CreditCardIcon size={12} />
          Upgrade Plan
        </Button>
      </div>
    );

  const isActive = tenant.status === TenantStatus.Active;
  if (!isActive) return <EmptyRow />;

  return (
    <div
      className={cn(
        "flex gap-2.5 items-center text-nb-gray-300 text-sm pr-5 whitespace-nowrap",
      )}
    >
      <CurrentPlan plan={currentPlanTier} />
      {currentPlanTier === PlanTier.TRIAL && (
        <RemainingTrialDays days={trialDaysRemaining} />
      )}
    </div>
  );
};

type RemainingTrialDaysProps = {
  days?: number;
};

const RemainingTrialDays = ({ days }: RemainingTrialDaysProps) => {
  if (days === undefined) return null;
  if (days === 1) return ` (${days} day left)`;
  if (days === 0) return ` (Trial has expired)`;

  return ` (${days} days left)`;
};

const CurrentPlan = ({ plan }: { plan: PlanTier }) => {
  return (
    <>
      <span
        className={cn(
          "h-2 w-2 rounded-full",
          plan == PlanTier.BUSINESS && "bg-netbird",
          plan == PlanTier.TEAM && "bg-sky-500",
          plan == PlanTier.FREE && "bg-nb-gray-500",
          plan == PlanTier.TRIAL && "bg-purple-400",
        )}
      ></span>
      {plan == PlanTier.BUSINESS && "Business"}
      {plan == PlanTier.TEAM && "Team"}
      {plan == PlanTier.FREE && "Free"}
      {plan == PlanTier.TRIAL && "Free Trial"}
    </>
  );
};

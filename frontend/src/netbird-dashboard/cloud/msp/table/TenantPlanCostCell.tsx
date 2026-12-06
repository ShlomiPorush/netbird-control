// Modified by netbird-control on 2026-12-03. See NOTICE.md.
import EmptyRow from "@nb/modules/common-table-rows/EmptyRow";
import { estimatedMonthlyCost, formatCost } from "@/lib/mspTenants";
import type { MspBillingPlan, MspTenant } from "@/lib/types";

type Props = {
  tenant: Pick<MspTenant, "status" | "usage" | "plan">;
  plans?: MspBillingPlan[];
  currency: string;
};

export const TenantPlanCostCell = ({ tenant, plans, currency }: Props) => {
  const cost = estimatedMonthlyCost(tenant, plans);
  if (cost === null) return <EmptyRow />;

  return (
    <div className={"flex gap-2.5 items-center text-sm text-nb-gray-300"}>
      <span
        className={
          "font-medium text-nb-gray-200/90 tracking-wide whitespace-nowrap"
        }
      >
        {formatCost(cost, currency)}
      </span>
    </div>
  );
};

// Modified by netbird-control on 2026-12-03. See NOTICE.md.
import { TabsContent, TabsTrigger } from "@nb/components/Tabs";
import { useIsMutating, useMutationState } from "@tanstack/react-query";
import { CreditCardIcon, Loader2 } from "lucide-react";
import { useState } from "react";
import { PlanCard } from "@nb/modules/billing/PlanCard";
import { useEditorConfirm } from "@/components/proxy/EditorConfirm";
import {
  catalogPlanFor,
  isActiveTenant,
  PLAN_TAB_WORDS,
  planChangeConfirm,
  planTier,
  type PlanButtonWords,
} from "@/lib/mspTenants";
import { tenantPlanMutationKey, useChangeTenantPlan } from "@/lib/mutations";
import { useMspBillingPlans } from "@/lib/queries";
import type { MspBillingPlan, MspTenant } from "@/lib/types";

type Props = {
  tenant: MspTenant;
};

type CardsProps = {
  tenant: MspTenant;
  words?: PlanButtonWords;
  disabled?: boolean;
  onChanged?: () => void;
};

export const TenantPlanCards = ({
  tenant,
  words = PLAN_TAB_WORDS,
  disabled = false,
  onChanged,
}: CardsProps) => {
  const catalog = useMspBillingPlans();
  const change = useChangeTenantPlan(tenant.id);
  const { ask, dialog } = useEditorConfirm();
  const mutationKey = tenantPlanMutationKey(tenant.id);
  const changing = useIsMutating({ mutationKey }) > 0;
  const pendingPriceIds = useMutationState({
    filters: { mutationKey, status: "pending" },
    select: (m) => m.state.variables as string,
  });
  const [confirming, setConfirming] = useState(false);
  const [boughtTier, setBoughtTier] = useState("");
  const [done, setDone] = useState("");
  const [failed, setFailed] = useState("");

  const currency = catalog.data?.currency || "usd";
  const plans = catalog.data?.plans || [];
  const tenantName = tenant.name || tenant.domain;
  const currentPlan = catalogPlanFor(
    boughtTier || planTier(tenant.plan),
    plans,
  );

  const choose = async (plan: MspBillingPlan) => {
    setConfirming(true);
    setDone("");
    setFailed("");
    try {
      const ok = await ask(
        planChangeConfirm(tenantName, plan, currency),
        "Change Plan",
        { danger: true },
      );
      if (!ok) return;
      await change.mutateAsync(plan.priceId);
      setBoughtTier(plan.tier);
      setDone(`${tenantName} is now on the ${plan.name} plan.`);
      onChanged?.();
    } catch (e) {
      setFailed((e as Error).message);
    } finally {
      setConfirming(false);
    }
  };

  if (catalog.isLoading) {
    return (
      <div
        className={
          "flex items-center justify-center gap-2 py-10 text-sm text-nb-gray-400"
        }
      >
        <Loader2 size={16} className={"animate-spin"} />
        Loading Plans…
      </div>
    );
  }
  if (catalog.error) {
    return (
      <PlanMessage
        title={"Plans Unavailable"}
        text={(catalog.error as Error).message}
      />
    );
  }
  if (!plans.length) {
    return (
      <PlanMessage
        title={"No Plans Available"}
        text={"NetBird returned no upgradeable plans for this account."}
      />
    );
  }

  return (
    <div className={"flex flex-col gap-4"}>
      <div className={"grid grid-cols-1 lg:grid-cols-2 gap-4"}>
        {plans.map((plan) => (
          <PlanCard
            key={plan.name}
            currentPlan={currentPlan}
            plan={plan}
            currency={currency}
            isSubscribing={changing && pendingPriceIds.includes(plan.priceId)}
            disabled={disabled || confirming || changing}
            onClick={choose}
            buttonText={words}
          />
        ))}
      </div>
      {done && (
        <p className={"text-sm text-green-600 dark:text-green-500"}>{done}</p>
      )}
      {failed && <p className={"text-sm text-red-500"}>{failed}</p>}
      {dialog}
    </div>
  );
};

const PlanMessage = ({ title, text }: { title: string; text: string }) => (
  <div
    className={
      "flex flex-col items-center gap-2 py-10 text-center text-nb-gray-400"
    }
  >
    <CreditCardIcon size={26} />
    <div className={"text-sm font-medium text-nb-gray-200"}>{title}</div>
    <div className={"text-sm max-w-md"}>{text}</div>
  </div>
);

export const MSPTenantPlanTab = ({ tenant }: Props) => {
  if (!isActiveTenant(tenant.status)) return null;

  return (
    <TabsContent value={"plan"} className={"px-8 pb-6"}>
      <TenantPlanCards tenant={tenant} />
    </TabsContent>
  );
};

export const MSPTenantPlanTabTrigger = ({ tenant }: Props) => {
  if (!isActiveTenant(tenant.status)) return null;

  return (
    <TabsTrigger value={"plan"}>
      <CreditCardIcon
        size={16}
        className={
          "text-nb-gray-500 group-data-[state=active]/trigger:text-netbird transition-all"
        }
      />
      Plan
    </TabsTrigger>
  );
};

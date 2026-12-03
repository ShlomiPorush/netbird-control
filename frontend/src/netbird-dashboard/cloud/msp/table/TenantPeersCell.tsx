// Modified by netbird-control on 2026-12-03. See NOTICE.md.
import Badge from "@nb/components/Badge";
import { cn } from "@nb/utils/helpers";
import { MonitorSmartphoneIcon } from "lucide-react";
import * as React from "react";
import Skeleton from "react-loading-skeleton";
import { useTenantPlan } from "@nb/cloud/msp/hooks/useTenantPlan";
import { Tenant, TenantStatus } from "@nb/cloud/msp/interfaces/Tenant";
import EmptyRow from "@nb/modules/common-table-rows/EmptyRow";

type Props = {
  tenant: Tenant;
};

export const TenantPeersCell = ({ tenant }: Props) => {
  const { stats, isLoading } = useTenantPlan({
    tenant,
  });

  if (isLoading) return <Skeleton width={60} height={32} />;

  const isActive = tenant.status === TenantStatus.Active;
  if (!isActive) return <EmptyRow />;

  return (
    <div className={cn("flex")}>
      <Badge variant={"gray"}>
        <MonitorSmartphoneIcon size={14} />
        <div>
          <span className={"font-medium text-xs"}>
            {stats?.active_peers || 0}
          </span>
        </div>
      </Badge>
    </div>
  );
};

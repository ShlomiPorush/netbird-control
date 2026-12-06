// Modified by netbird-control on 2026-12-03. See NOTICE.md.
import Badge from "@nb/components/Badge";
import { cn } from "@nb/utils/helpers";
import { Users2Icon } from "lucide-react";
import EmptyRow from "@nb/modules/common-table-rows/EmptyRow";
import type { MspTenant } from "@/lib/types";

type Props = {
  tenant: Pick<MspTenant, "usage">;
};

export const TenantUsersCell = ({ tenant }: Props) => {
  if (!tenant.usage) return <EmptyRow />;

  return (
    <div className={cn("flex")}>
      <div className={"flex gap-3 items-center text-sm"}>
        <Badge variant={"gray"}>
          <Users2Icon size={14} />
          <div>
            <span className={"font-medium text-xs"}>
              {tenant.usage.activeUsers || 0}
            </span>
          </div>
        </Badge>
      </div>
    </div>
  );
};

// Modified by netbird-control on 2026-12-03. See NOTICE.md.
import Button from "@nb/components/Button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@nb/components/DropdownMenu";
import { cn } from "@nb/utils/helpers";
import {
  ArrowRightLeft,
  GitCompareArrows,
  KeyRound,
  MoreVertical,
  ShieldCheckIcon,
  SquarePenIcon,
  Trash2,
} from "lucide-react";
import { useTenants } from "@nb/cloud/msp/contexts/TenantsProvider";
import {
  isManageableTenant,
  isPendingTenant,
  tenantCredentialState,
  type CredentialState,
} from "@/lib/mspTenants";
import type { MspTenant } from "@/lib/types";

type Props = {
  tenant: MspTenant;
};

export const KEY_TINT: Record<CredentialState, string> = {
  expiring: "text-amber-500",
  ok: "text-green-500",
  none: "",
};

export const TenantActionCell = ({ tenant }: Props) => {
  const {
    openEditTenantModal,
    openTokenModal,
    openSettingsSyncModal,
    verifyDomain,
    verifyingId,
    manageTenant,
    deleteTenant,
  } = useTenants();
  const isPending = isPendingTenant(tenant.status);
  const canManage = isManageableTenant(tenant.status);
  const name = tenant.name || tenant.domain;

  return (
    <div className={"flex justify-end pr-4 items-center gap-2"}>
      {isPending && (
        <Button
          variant={"default-outline"}
          size={"sm"}
          className={"max-h-[38px]"}
          disabled={verifyingId === tenant.id}
          onClick={() => verifyDomain(tenant)}
          data-testid={"tenant-verify"}
        >
          <ShieldCheckIcon size={14} />
          Verify Domain
        </Button>
      )}

      {canManage && (
        <Button
          variant={"default-outline"}
          size={"sm"}
          className={"max-h-[38px]"}
          title={`Manage ${name}'s network`}
          onClick={() => manageTenant(tenant)}
          data-testid={"tenant-manage"}
        >
          <ArrowRightLeft size={14} />
          Manage
        </Button>
      )}

      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          asChild={true}
          onClick={(e) => {
            e.stopPropagation();
            e.preventDefault();
          }}
        >
          <Button
            variant={"secondary"}
            size={"sm"}
            className={"!px-3"}
            aria-label={`Actions for ${name}`}
            data-testid={"tenant-menu"}
          >
            <MoreVertical size={16} className={"shrink-0"} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-auto" align="end">
          {canManage && (
            <DropdownMenuItem onClick={() => openSettingsSyncModal(tenant)}>
              <div className={"flex gap-3 items-center"}>
                <GitCompareArrows size={14} className={"shrink-0"} />
                Settings Sync
              </div>
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={() => openTokenModal(tenant)}>
            <div className={"flex gap-3 items-center"}>
              <KeyRound
                size={14}
                className={cn(
                  "shrink-0",
                  KEY_TINT[tenantCredentialState(tenant)],
                )}
              />
              Tenant API Access
            </div>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => openEditTenantModal(tenant)}>
            <div className={"flex gap-3 items-center"}>
              <SquarePenIcon size={14} className={"shrink-0"} />
              Edit
            </div>
          </DropdownMenuItem>
          <DropdownMenuItem
            variant={"danger"}
            onClick={() => deleteTenant(tenant)}
          >
            <div className={"flex gap-3 items-center"}>
              <Trash2 size={14} className={"shrink-0"} />
              Delete
            </div>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
};

// Modified by netbird-control on 2026-12-03. See NOTICE.md.
import { getAvatarStyle } from "@nb/utils/avatar";
import { cn, generateColorFromString } from "@nb/utils/helpers";
import type { MspTenant } from "@/lib/types";

type Props = {
  tenant: Pick<MspTenant, "name" | "domain">;
};

export const TenantNameCell = ({ tenant }: Props) => {
  const name = tenant.name || tenant.domain;

  return (
    <div className={cn("flex gap-3 px-2 py-1 items-center min-w-0")}>
      <div
        className={
          "initials-avatar w-10 h-10 bg-nb-gray-900 border-nb-gray-800 flex items-center shrink-0 rounded-full justify-center text-sm font-medium relative uppercase"
        }
        style={getAvatarStyle(generateColorFromString(name))}
      >
        <span>{name.charAt(0)}</span>
      </div>
      <div
        className={
          "flex flex-col items-start justify-center text-xs pr-1 pl-1 relative mt-1 whitespace-nowrap min-w-0"
        }
      >
        <span
          className={
            "text-[0.95rem] text-nb-gray-100 font-medium mb-0.5 max-w-full truncate"
          }
        >
          {name}
        </span>
        <span className={"text-sm text-nb-gray-400 max-w-full truncate"}>
          {tenant.domain}
        </span>
      </div>
    </div>
  );
};

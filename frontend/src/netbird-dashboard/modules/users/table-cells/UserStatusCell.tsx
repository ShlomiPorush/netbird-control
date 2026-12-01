// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import FullTooltip from "@nb/components/FullTooltip";
import { cn } from "@nb/utils/helpers";
import { HelpCircle } from "lucide-react";
import { userStatus } from "@/components/users/userRules";
import type { NbUser } from "@/lib/types";

type Props = {
  user: Pick<NbUser, "status" | "is_blocked" | "pending_approval">;
};

export default function UserStatusCell({ user }: Readonly<Props>) {
  const { key, label: text, dot: color } = userStatus(user);

  const showTooltip = key === "invited";

  const tooltipContent = (
    <div className={"max-w-xs text-xs flex flex-col gap-2"}>
      <div>
        This user was invited but has not accepted the invitation yet. Use the
        Resend button to send another invitation email.
      </div>
    </div>
  );

  return (
    <div onClick={(e) => e.stopPropagation()}>
      <FullTooltip
        content={tooltipContent}
        interactive={true}
        side="right"
        disabled={!showTooltip}
      >
        <div
          className={cn("flex gap-2.5 items-center text-nb-gray-300 text-sm")}
          data-testid={"user-status-cell"}
        >
          <span className={cn("h-2 w-2 rounded-full", color)}></span>
          {text}
          {showTooltip && (
            <HelpCircle size={14} className="text-netbird cursor-help" />
          )}
        </div>
      </FullTooltip>
    </div>
  );
}

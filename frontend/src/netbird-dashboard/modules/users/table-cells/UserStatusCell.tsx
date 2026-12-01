// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import FullTooltip from "@nb/components/FullTooltip";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@nb/components/Popover";
import { cn } from "@nb/utils/helpers";
import { HelpCircle } from "lucide-react";
import { userStatus } from "@/components/users/userRules";
import type { NbUser } from "@/lib/types";
import { useTapInsteadOfHover } from "@/lib/useTapInsteadOfHover";

type Props = {
  user: Pick<NbUser, "status" | "is_blocked" | "pending_approval">;
};

export default function UserStatusCell({ user }: Readonly<Props>) {
  const { key, label: text, dot: color } = userStatus(user);
  const tap = useTapInsteadOfHover();

  const showTooltip = key === "invited";

  const tooltipContent = (
    <div className={"max-w-xs text-xs flex flex-col gap-2"}>
      <div>
        This user was invited but has not accepted the invitation yet. Use the
        Resend button to send another invitation email.
      </div>
    </div>
  );

  const status = (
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
  );

  if (showTooltip && tap) {
    return (
      <div onClick={(e) => e.stopPropagation()}>
        <Popover>
          <PopoverTrigger asChild>
            <button type={"button"} className={"text-left"}>
              {status}
            </button>
          </PopoverTrigger>
          <PopoverContent side={"top"} className={"w-auto max-w-[90vw]"}>
            {tooltipContent}
          </PopoverContent>
        </Popover>
      </div>
    );
  }

  return (
    <div onClick={(e) => e.stopPropagation()}>
      <FullTooltip
        content={tooltipContent}
        interactive={true}
        side="right"
        disabled={!showTooltip}
      >
        {status}
      </FullTooltip>
    </div>
  );
}

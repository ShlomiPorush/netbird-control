// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import TextWithTooltip from "@nb/components/ui/TextWithTooltip";
import { getAvatarStyle } from "@nb/utils/avatar";
import { generateColorFromUser } from "@nb/utils/helpers";
import EmptyRow from "@nb/modules/common-table-rows/EmptyRow";
import type { ProxyAccessLog } from "@/lib/types";

type Props = {
  event: ProxyAccessLog;
};

export const ReverseProxyEventsUserCell = ({ event }: Props) => {
  if (!event.user_id && !event.userName) {
    return <EmptyRow className={"px-3"} />;
  }

  const displayName = event.userName || event.user_id || "";
  const color = generateColorFromUser({
    id: event.user_id || displayName,
    name: displayName,
    email: "",
  });

  return (
    <div className={"flex items-center gap-2 py-2 px-3"}>
      <div
        className={
          "initials-avatar w-8 h-8 rounded-full flex items-center justify-center text-neutral-700 dark:text-white uppercase text-xs font-medium bg-nb-gray-900 shrink-0"
        }
        style={getAvatarStyle(color)}
      >
        {displayName.charAt(0) || "?"}
      </div>

      <div className="flex flex-col gap-0 min-w-0">
        <span className={"text-sm text-nb-gray-200 truncate"}>
          <TextWithTooltip text={displayName} maxChars={20} />
        </span>
      </div>
    </div>
  );
};

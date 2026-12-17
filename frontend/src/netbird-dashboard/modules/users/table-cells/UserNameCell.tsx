// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import { getAvatarStyle } from "@nb/utils/avatar";
import { cn, generateColorFromUser } from "@nb/utils/helpers";
import { Ban, Clock, Cog } from "lucide-react";
import TextWithTooltip from "@nb/components/ui/TextWithTooltip";
import { userStatus } from "@/components/users/userRules";
import type { NbUser } from "@/lib/types";

type Props = {
  user: NbUser;
  isCurrent?: boolean;
  fluid?: boolean;
};

export default function UserNameCell({
  user,
  isCurrent,
  fluid = false,
}: Readonly<Props>) {
  const status = userStatus(user).key;

  const getStatusIcon = () => {
    if (status === "pending") {
      return {
        color: "bg-netbird text-netbird-950",
        icon: <Clock size={12} />,
      };
    }
    if (status === "blocked") {
      return { color: "bg-red-500 text-red-100", icon: <Ban size={12} /> };
    }
    if (status === "invited") {
      return {
        color: "bg-yellow-400 text-yellow-900",
        icon: <Clock size={12} />,
      };
    }
    return { color: "bg-gray-400", icon: <Clock size={12} /> };
  };

  const { color, icon } = getStatusIcon();

  return (
    <div
      className={cn(
        "flex gap-4 px-2 py-1 items-center min-w-0",
        !fluid && "max-w-[300px]",
      )}
      data-testid={"user-name-cell"}
    >
      <div
        className={
          "initials-avatar w-10 h-10 shrink-0 rounded-full relative flex items-center justify-center text-neutral-700 dark:text-white uppercase text-md font-medium bg-nb-gray-900"
        }
        style={getAvatarStyle(generateColorFromUser(user))}
      >
        {!user?.name && !user?.id && <Cog size={12} />}
        {user?.name?.charAt(0) || user?.email?.charAt(0) || user?.id?.charAt(0)}
        {(status == "invited" || status == "blocked") && (
          <div
            className={cn(
              "w-5 h-5 absolute -right-1 -bottom-1 bg-nb-gray-930 rounded-full flex items-center justify-center border-2 border-nb-gray-950",
              color,
            )}
          >
            {icon}
          </div>
        )}
      </div>
      <div className={"flex flex-col justify-center min-w-0"}>
        <span className={cn("text-base font-medium flex items-center gap-3 min-w-0")}>
          {fluid ? (
            <TextWithTooltip text={user.name || user.email || user.id} fluid={true} />
          ) : (
            <span className={"truncate"}>{user.name || user.email || user.id}</span>
          )}
          {isCurrent && (
            <span
              className={
                "shrink-0 bg-sky-100 border border-sky-700 text-sky-800 dark:bg-sky-900 dark:text-sky-200 rounded-full text-[9px] uppercase tracking-wider px-2 py-2 leading-[0]"
              }
            >
              You
            </span>
          )}
        </span>
        {user.name &&
          user.email &&
          (fluid ? (
            <TextWithTooltip
              text={user.email}
              className={"text-sm text-nb-gray-400"}
              fluid={true}
            />
          ) : (
            <span className={"text-sm text-nb-gray-400 truncate"}>
              {user.email}
            </span>
          ))}
      </div>
    </div>
  );
}

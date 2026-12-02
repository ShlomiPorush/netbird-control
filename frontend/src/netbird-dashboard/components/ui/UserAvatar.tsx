// Modified by netbird-control on 2026-12-01. See NOTICE.md.
import { getAvatarStyle } from "@nb/utils/avatar";
import { cn, generateColorFromUser } from "@nb/utils/helpers";
import { useApplicationContext } from "@nb/contexts/ApplicationProvider";

type Props = {
  size?: "default" | "small" | "large" | "medium";
};
export const UserAvatar = ({ size = "default" }: Props) => {
  const { user } = useApplicationContext();

  return (
    <div
      className={cn(
        "initials-avatar rounded-full flex items-center justify-center bg-nb-gray-900 text-netbird uppercase",
        size == "small" && "w-8 h-8",
        size == "medium" && "w-[2.2rem] h-[2.2rem]",
        size == "default" && "w-10 h-10",
        size == "large" && "w-12 h-12",
      )}
      style={getAvatarStyle(generateColorFromUser(user))}
    >
      {user?.name?.charAt(0) || user?.id?.charAt(0)}
    </div>
  );
};

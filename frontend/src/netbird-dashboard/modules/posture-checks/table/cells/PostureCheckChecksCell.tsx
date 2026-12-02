// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import { cn } from "@nb/utils/helpers";
import {
  Disc3Icon,
  FileKey2Icon,
  FlagIcon,
  NetworkIcon,
  ServerCogIcon,
  ShieldQuestionIcon,
} from "lucide-react";
import * as React from "react";
import NetBirdIcon from "@nb/assets/icons/NetBirdIcon";
import {
  CHECK_TITLES,
  checkKeyTitle,
  unknownCheckKeys,
} from "@/components/policies/postureCheckKinds";
import type { PostureCheck } from "@/lib/types";

type Props = {
  check: PostureCheck;
  children?: React.ReactNode;
  disableHover?: boolean;
  className?: string;
  onClick?: () => void;
};
export const PostureCheckChecksCell = ({
  check,
  children,
  disableHover = false,
  className,
  onClick,
}: Props) => {
  const checks = check.checks || {};
  const unknown = unknownCheckKeys(checks);
  const content = (
    <div
      className={cn(
        "flex items-center gap-3 bg-nb-gray-900/80  border border-nb-gray-800/50 py-1 rounded-full px-1 transition-all",
        !disableHover && "hover:bg-nb-gray-800",
        className,
      )}
    >
      <div className={"flex -space-x-2 text-white dark:text-inherit"}>
        {checks.nb_version_check && (
          <div
            title={CHECK_TITLES.nb_version_check.title}
            className={cn(
              "bg-gradient-to-tr from-netbird-200 to-netbird-100 h-8 w-8 rounded-full flex items-center justify-center relative z-[10] hover:scale-[1.1] transition-all",
            )}
          >
            <NetBirdIcon size={14} />
          </div>
        )}

        {checks.geo_location_check && (
          <div
            title={CHECK_TITLES.geo_location_check.title}
            className={cn(
              "bg-gradient-to-tr from-indigo-500 to-indigo-400 h-8 w-8 rounded-full flex items-center justify-center relative z-[9] hover:scale-[1.1] transition-all",
            )}
          >
            <FlagIcon size={14} />
          </div>
        )}

        {checks.os_version_check && (
          <div
            title={CHECK_TITLES.os_version_check.title}
            className={cn(
              "bg-gradient-to-tr from-[#616E79] to-[#7C8994] dark:to-[#A3ADB5] h-8 w-8 rounded-full flex items-center justify-center relative z-[8] hover:scale-[1.1] transition-all",
            )}
          >
            <Disc3Icon size={14} />
          </div>
        )}

        {checks.peer_network_range_check && (
          <div
            title={CHECK_TITLES.peer_network_range_check.title}
            className={cn(
              "bg-gradient-to-tr from-blue-500 to-blue-400 h-8 w-8 rounded-full flex items-center justify-center relative z-[8] hover:scale-[1.1] transition-all",
            )}
          >
            <NetworkIcon size={14} />
          </div>
        )}

        {checks.process_check && (
          <div
            title={CHECK_TITLES.process_check.title}
            className={cn(
              "bg-gradient-to-tr from-[#616E79] to-[#7C8994] dark:to-[#A3ADB5] h-8 w-8 rounded-full flex items-center justify-center relative z-[8] hover:scale-[1.1] transition-all",
            )}
          >
            <ServerCogIcon size={14} />
          </div>
        )}

        {checks.certificate_check && (
          <div
            title={CHECK_TITLES.certificate_check.title}
            className={cn(
              "bg-gradient-to-tr from-purple-500 to-purple-400 h-8 w-8 rounded-full flex items-center justify-center relative z-[8] hover:scale-[1.1] transition-all",
            )}
          >
            <FileKey2Icon size={14} />
          </div>
        )}

        {unknown.map((key) => (
          <div
            key={key}
            title={checkKeyTitle(key)}
            className={cn(
              "bg-gradient-to-tr from-[#616E79] to-[#7C8994] dark:to-[#A3ADB5] h-8 w-8 rounded-full flex items-center justify-center relative z-[7] hover:scale-[1.1] transition-all",
            )}
          >
            <ShieldQuestionIcon size={14} />
          </div>
        ))}
      </div>
      {children}
    </div>
  );

  if (!onClick) return <div className={"flex"}>{content}</div>;

  return (
    <div className={"flex"}>
      <button
        type={"button"}
        className={"rounded-full"}
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
        aria-label={`Show the settings of ${check.name}`}
      >
        {content}
      </button>
    </div>
  );
};

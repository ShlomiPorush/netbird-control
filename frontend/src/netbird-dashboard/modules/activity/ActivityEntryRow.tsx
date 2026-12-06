// Modified by netbird-control on 2026-12-03. See NOTICE.md.
import Card from "@nb/components/Card";
import TextWithTooltip from "@nb/components/ui/TextWithTooltip";
import { getAvatarStyle } from "@nb/utils/avatar";
import { cn, generateColorFromUser } from "@nb/utils/helpers";
import { AlertCircle, ArrowUpRight, Cog, PlusIcon, XIcon } from "lucide-react";
import React from "react";
import type { ActionColor } from "@nb/modules/activity/utils";

export type { ActionColor };

export type ActivityUser = {
  id?: string;
  name?: string;
  email?: string;
};

const ActionIcons: Record<ActionColor, React.ReactNode> = {
  green: <PlusIcon size={12} />,
  red: <XIcon size={12} />,
  "blue-darker": <ArrowUpRight size={12} />,
  netbird: <AlertCircle size={12} />,
};

type Props = {
  icon: React.ReactNode;
  color: ActionColor;
  user?: ActivityUser;
  time: string;
  badges?: React.ReactNode;
  subline?: React.ReactNode;
  actions?: React.ReactNode;
  description: React.ReactNode;
  details?: React.ReactNode;
  testId?: string;
};

export const ActivityEntryRow = ({
  icon,
  color,
  user,
  time,
  badges,
  subline,
  actions,
  description,
  details,
  testId,
}: Props) => {
  return (
    <div
      className={"flex items-start gap-4 md:gap-6 relative max-w-[735px] pb-10"}
      data-testid={testId}
      data-color={color}
    >
      <VerticalLine />

      <div
        className={cn(
          "w-10 h-10 shrink-0 relative rounded-full border-0 bg-nb-gray-800 dark:bg-nb-gray-900 border-nb-gray-800 flex items-center justify-center uppercase text-sm font-medium text-nb-gray-300",
        )}
      >
        {icon}
        <div
          className={cn(
            "w-6 h-6 absolute -right-1 -bottom-1 bg-nb-gray-930 rounded-full flex items-center justify-center border-4 border-nb-gray-950",
            color == "red" &&
              "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-500 ",
            color == "green" &&
              "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-400 ",
            color == "blue-darker" &&
              "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-500 ",
            color == "netbird" &&
              "bg-netbird-100 text-netbird-700 dark:bg-netbird-950 dark:text-netbird-500",
          )}
        >
          {ActionIcons[color]}
        </div>
      </div>

      <div className={"flex flex-col w-full min-w-0 gap-2"}>
        <div className={"flex flex-wrap justify-between gap-x-4 gap-y-1"}>
          <div className={"min-w-0"}>
            <div className={"flex flex-wrap items-center gap-x-2 gap-y-1"}>
              <div
                className={
                  "initials-avatar w-4 h-4 rounded-full flex items-center justify-center text-neutral-700 dark:text-white uppercase text-[9px] font-medium bg-nb-gray-900"
                }
                style={getAvatarStyle(generateColorFromUser(user))}
              >
                {!user?.name && !user?.id && <Cog size={12} />}
                {user?.name?.charAt(0) || user?.id?.charAt(0)}
              </div>

              <span className={"text-sm text-nb-gray-200"}>
                <TextWithTooltip
                  text={user?.name || user?.id || "System"}
                  maxChars={20}
                />
              </span>
              {user?.email && (
                <span className={"text-sm text-nb-gray-400 font-light"}>
                  <TextWithTooltip text={user.email} maxChars={20} />
                </span>
              )}
              {badges}
            </div>
            {subline}
          </div>

          <span
            className={"flex gap-2 items-center text-nb-gray-400 text-xs mr-1"}
          >
            <div className={"h-1 w-1 bg-nb-gray-700 rounded-full"}></div>
            {time}
            {actions}
          </span>
        </div>

        <Card
          className={
            "w-full relative bg-white dark:bg-nb-gray-925 border-nb-gray-800 dark:border-nb-gray-900 text-sm text-nb-gray-300 flex flex-col px-4 pt-3 pb-3"
          }
        >
          <div className={"flex gap-4"}>
            <div
              className={
                "flex items-center flex-wrap text-nb-gray-300 text-sm leading-[2] min-w-0"
              }
            >
              {description}
            </div>
          </div>
          {details}
        </Card>
      </div>
    </div>
  );
};

function VerticalLine() {
  return (
    <div
      className={
        "absolute left-0 top-0 translate-y-12 h-[56%] bg-nb-gray-700 dark:bg-nb-gray-900/50 w-[2px] ml-[20px] z-0"
      }
    ></div>
  );
}

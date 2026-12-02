// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import TruncatedText from "@nb/components/ui/TruncatedText";
import { cn } from "@nb/utils/helpers";
import { WorkflowIcon } from "lucide-react";

type DeviceCardProps = {
  name: string;
  className?: string;
  description?: string;
};

export const DeviceCard = ({
  name,
  className,
  description,
}: DeviceCardProps) => {
  return (
    <div
      className={cn(
        "flex shrink-0 items-center gap-2.5 text-nb-gray-200 text-left py-1 pl-3 pr-4 rounded-md group/machine my-0 w-[230px]",
        !description && "py-2",
        className,
      )}
    >
      <div
        className={cn(
          "flex items-center justify-center rounded-md h-9 w-9 shrink-0 bg-nb-gray-900 transition-all",
          "group-hover:bg-nb-gray-800 relative",
        )}
      >
        <WorkflowIcon size={14} className={"text-nb-gray-300"} />
      </div>
      <div
        className={
          "flex flex-col gap-0 justify-center top-[0.15rem] leading-tight relative"
        }
      >
        <span
          className={
            "font-normal text-[0.85rem] text-nb-gray-100 flex items-center gap-2"
          }
        >
          <TruncatedText
            text={name || "Unknown"}
            maxWidth={"150px"}
            hideTooltip={true}
          />
        </span>
        {description && (
          <span
            className={
              "text-sm font-normal text-nb-gray-400 relative whitespace-nowrap font-mono text-[0.78rem]"
            }
          >
            <TruncatedText text={description} maxWidth={"160px"} />
          </span>
        )}
      </div>
    </div>
  );
};

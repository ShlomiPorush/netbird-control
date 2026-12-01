// Modified by netbird-control on 2026-12-01. See NOTICE.md.
import MemoizedNetBirdIcon from "@nb/components/ui/MemoizedNetBirdIcon";
import TextWithTooltip from "@nb/components/ui/TextWithTooltip";
import { useOverflowTooltip } from "@nb/hooks/useOverflowTooltip";
import { PeerOperatingSystemIcon } from "@nb/modules/peers/PeerOperatingSystemIcon";
import FullTooltip from "@nb/components/FullTooltip";

type Props = {
  version: string;
  os: string;
  serial?: string;
};
export default function PeerVersionCell({ version, os, serial }: Props) {
  const displayVersion = version == "development" ? "dev" : version;
  const hasSerial = !!serial && serial !== "";
  const {
    ref: osRef,
    open: osTooltipOpen,
    isOverflowing: isOsTruncated,
    onOpenChange: onOsTooltipOpenChange,
  } = useOverflowTooltip<HTMLSpanElement>(hasSerial);

  return (
    <div className={"flex flex-col gap-1 min-w-0"}>
      <div className="flex gap-2 text-nb-gray-300 dark:text-neutral-300 items-center min-w-0">
        <MemoizedNetBirdIcon />
        <TextWithTooltip text={displayVersion || "-"} fluid={true} />
      </div>

      {os && os !== "" && os !== " " && (
        <FullTooltip
          delayDuration={500}
          customOpen={osTooltipOpen}
          customOnOpenChange={onOsTooltipOpenChange}
          className={"flex w-full min-w-0"}
          content={
            <div className={"text-xs"}>
              {isOsTruncated && <div className={"text-nb-gray-100"}>{os}</div>}
              {hasSerial && (
                <div>
                  <span className={"text-nb-gray-100 font-medium"}>
                    Serial:{" "}
                  </span>
                  {serial}
                </div>
              )}
            </div>
          }
        >
          <div
            className={
              "flex items-center gap-2 text-nb-gray-300 dark:text-neutral-300 whitespace-nowrap min-w-0"
            }
          >
            <span className={"shrink-0"}>
              <PeerOperatingSystemIcon os={os} />
            </span>
            <span ref={osRef} className={"truncate"}>
              {os}
            </span>
          </div>
        </FullTooltip>
      )}
    </div>
  );
}

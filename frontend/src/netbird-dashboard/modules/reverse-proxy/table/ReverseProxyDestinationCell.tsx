// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import CopyToClipboardText from "@nb/components/CopyToClipboardText";
import { cn } from "@nb/utils/helpers";
import EmptyRow from "@nb/modules/common-table-rows/EmptyRow";
import type { ReverseProxyTargetDetail } from "@nb/modules/reverse-proxy/targets/ReverseProxyTargetContext";

type Props = {
  target: ReverseProxyTargetDetail;
};

export default function ReverseProxyDestinationCell({
  target,
}: Readonly<Props>) {
  if (!target.destination || target.destination === "unknown")
    return <EmptyRow />;

  return (
    <div
      className={cn(
        "flex items-center gap-2 text-nb-gray-300 dark:text-neutral-300 font-light truncate",
        !target.enabled && "opacity-30",
      )}
    >
      <CopyToClipboardText>
        <span className={"font-normal truncate font-mono text-[0.82rem]"}>
          {target.destination}
        </span>
      </CopyToClipboardText>
    </div>
  );
}

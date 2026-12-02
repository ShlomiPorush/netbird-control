// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import { DeviceCard } from "@nb/components/DeviceCard";
import { cn } from "@nb/utils/helpers";
import EmptyRow from "@nb/modules/common-table-rows/EmptyRow";
import type { ReverseProxyTargetDetail } from "@nb/modules/reverse-proxy/targets/ReverseProxyTargetContext";

type Props = {
  target: ReverseProxyTargetDetail;
  wrapperClassName?: string;
  deviceClassName?: string;
  address?: string;
};

export const ReverseProxyTargetDevice = ({
  target,
  wrapperClassName = "h-[59px]",
  deviceClassName = "",
  address,
}: Props) => {
  if (!target.name)
    return (
      <div
        className={cn("flex items-center relative left-1", wrapperClassName)}
      >
        <EmptyRow />
      </div>
    );

  return (
    <div className={cn("flex items-center relative -left-2", wrapperClassName)}>
      <DeviceCard
        name={target.name}
        description={address ?? target.sub}
        className={cn(!target.enabled && "opacity-40", "pl-2", deviceClassName)}
      />
    </div>
  );
};

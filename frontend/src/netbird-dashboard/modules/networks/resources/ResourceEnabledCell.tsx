// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import { ToggleSwitch } from "@nb/components/ToggleSwitch";
import type { Resource } from "@/lib/types";

type Props = {
  resource: Resource;
  onToggle?: () => void;
};
export const ResourceEnabledCell = ({ resource, onToggle }: Props) => {
  return (
    <div className={"flex"} onClick={(e) => e.stopPropagation()}>
      <ToggleSwitch
        checked={resource.enabled !== false}
        size={"small"}
        onClick={() => onToggle?.()}
        disabled={!onToggle}
        aria-label={resource.enabled === false ? "Enable" : "Disable"}
      />
    </div>
  );
};

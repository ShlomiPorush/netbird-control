// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import { Label } from "@nb/components/Label";
import HelpText from "@nb/components/HelpText";
import {
  SelectDropdown,
  SelectOption,
} from "@nb/components/select/SelectDropdown";
import { EyeIcon, PowerOffIcon, ShieldCheckIcon } from "lucide-react";

type Props = {
  value: string;
  onChange: (value: string) => void;
};

const CROWDSEC_OPTIONS: SelectOption[] = [
  {
    value: "off",
    label: "Disabled",
    icon: (props) => <PowerOffIcon {...props} />,
  },
  {
    value: "enforce",
    label: "Enforce",
    icon: (props) => <ShieldCheckIcon {...props} />,
  },
  {
    value: "observe",
    label: "Observe",
    icon: (props) => <EyeIcon {...props} />,
  },
];

export const ReverseProxyCrowdSecIPReputation = ({
  value,
  onChange,
}: Props) => {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-10 justify-between mb-6">
      <div className="min-w-0">
        <Label>CrowdSec IP Reputation</Label>
        <HelpText margin={false}>
          Detect malicious IPs with CrowdSec.{" "}
          <b className={"text-nb-gray-100 dark:text-white"}>Enforce</b> to block them or{" "}
          <b className={"text-nb-gray-100 dark:text-white"}>Observe</b> to only log without
          blocking.
        </HelpText>
      </div>

      <div className="w-full sm:w-[260px] shrink-0" data-testid="crowdsec-mode-trigger">
        <SelectDropdown
          value={value || "off"}
          onChange={onChange}
          options={CROWDSEC_OPTIONS}
        />
      </div>
    </div>
  );
};

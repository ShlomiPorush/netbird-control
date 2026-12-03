// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import { Callout } from "@nb/components/Callout";
import HelpText from "@nb/components/HelpText";
import { Label } from "@nb/components/Label";
import {
  SelectDropdown,
  SelectOption,
} from "@nb/components/select/SelectDropdown";
import { AlertTriangle, LockKeyhole, LockOpen, ShieldX } from "lucide-react";
import { normPath, type AccessAction } from "@/lib/proxyEditor";

type Props = {
  value: AccessAction;
  onChange: (value: AccessAction) => void;
  privateService: boolean;
  serviceDomain: string;
  path: string;
};

export default function ReverseProxyTargetAccessControl({
  value,
  onChange,
  privateService,
  serviceDomain,
  path,
}: Readonly<Props>) {
  const options: SelectOption[] = [
    {
      label: "Use Service Authentication",
      value: "inherit",
      icon: LockKeyhole,
    },
    ...(privateService && value !== "bypass"
      ? []
      : [
          {
            label: "Bypass Authentication",
            value: "bypass",
            icon: LockOpen,
          },
        ]),
    {
      label: "Block Access",
      value: "block",
      icon: ShieldX,
    },
  ];
  const location = normPath(path);

  return (
    <div
      className={"flex flex-col gap-3"}
      data-testid={"target-access-control-setting"}
    >
      <div className={"flex flex-col gap-3 sm:flex-row sm:items-center justify-between sm:gap-6"}>
        <div>
          <Label>Access</Label>
          <HelpText className={"mb-0 max-w-sm"}>
            What happens to requests that start with this location.
          </HelpText>
        </div>
        <div className={"w-full sm:w-[260px] shrink-0"}>
          <SelectDropdown
            value={value}
            onChange={(next) => onChange(next as AccessAction)}
            options={options}
            popoverWidth={260}
            data-testid={"target-access-action"}
          />
        </div>
      </div>
      {value === "bypass" && !privateService && (
        <Callout
          variant={"warning"}
          icon={<AlertTriangle size={14} className={"shrink-0 relative top-[3px]"} />}
        >
          Requests to{" "}
          <span className={"font-mono"}>
            {serviceDomain || "this service"}
            {location}
          </span>
          {location === "/" ? " (the whole service)" : " and everything under it"} skip
          SSO, password, PIN and header authentication. CIDR, country and CrowdSec
          (Enforce) restrictions still apply.
        </Callout>
      )}
      {privateService && value === "bypass" && (
        <HelpText className={"mb-0 !text-red-500"}>
          Bypass Authentication isn&apos;t available on a NetBird-Only service -
          choose another option.
        </HelpText>
      )}
      <HelpText className={"mb-0"}>
        {privateService ? "NetBird-Only services allow Block Access only. " : ""}
        The location matches as a literal, case-sensitive prefix: /api also
        matches /apix and /api/v2. Every proxy in the cluster must run NetBird
        v0.81 or newer - older proxies ignore this setting, so saving it
        doesn&apos;t prove it is enforced.
      </HelpText>
    </div>
  );
}

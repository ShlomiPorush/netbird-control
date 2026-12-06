// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Badge from "@nb/components/Badge";
import Button from "@nb/components/Button";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@nb/components/HoverCard";
import {
  FlagIcon,
  LucideIcon,
  NetworkIcon,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  WorkflowIcon,
  Settings,
} from "lucide-react";
import { useMemo } from "react";
import { useCountries } from "@/lib/queries";
import type { ProxyService } from "@/lib/types";

type RuleEntry = {
  key: string;
  label: string;
  Icon: LucideIcon;
  value: string;
  blocked?: boolean;
};

const ruleIcon = (label: string): LucideIcon => {
  if (label.includes("Countr")) return FlagIcon;
  if (label === "CrowdSec") return ShieldAlert;
  if (label.includes("CIDR")) return NetworkIcon;
  return WorkflowIcon;
};

type Props = {
  reverseProxy: ProxyService;
  onConfigure: () => void;
};

export default function ReverseProxyAccessControlCell({
  reverseProxy,
  onConfigure,
}: Readonly<Props>) {
  const aclRules = reverseProxy.aclRules;
  const rules = useMemo(() => aclRules ?? [], [aclRules]);
  const hasCountries = rules.some((r) => r.label.includes("Countr"));
  const { data: countries } = useCountries(hasCountries);
  const ruleCount = reverseProxy.aclCount ?? 0;

  const ruleGroups = useMemo<RuleEntry[]>(() => {
    const countryName = (code: string) =>
      countries?.find((c) => c.country_code === code)?.country_name ?? code;
    return rules.map((rule, i) => ({
      key: `${rule.label}-${i}`,
      label: rule.label,
      Icon: ruleIcon(rule.label),
      value: rule.label.includes("Countr")
        ? rule.value
            .split(",")
            .map((code) => countryName(code.trim()))
            .join(", ")
        : rule.value,
      blocked: rule.allow === false,
    }));
  }, [rules, countries]);

  const rulesBadge = (
    <Badge
      variant={"gray"}
      className={
        "cursor-pointer !rounded-r-none !border-r-0 !h-[34px] !px-2 min-w-[50px] hover:bg-nb-gray-930 dark:hover:bg-nb-gray-930 transition-all"
      }
    >
      {ruleCount > 0 ? (
        <ShieldCheck size={12} className="text-green-500" />
      ) : (
        <ShieldOff size={12} className="text-red-500" />
      )}
      <span className={"font-medium text-xs"}>{ruleCount}</span>
    </Badge>
  );

  return (
    <div
      className={"flex"}
      data-access-control-cell
      onClick={(e) => {
        e.stopPropagation();
        onConfigure();
      }}
    >
      <div className={"flex items-center"}>
        <HoverCard openDelay={200} closeDelay={100}>
          <HoverCardTrigger asChild={true}>{rulesBadge}</HoverCardTrigger>
          {ruleGroups.length > 0 && (
            <HoverCardContent
              className={"p-0"}
              sideOffset={14}
              onClick={(e) => e.stopPropagation()}
            >
              <div className={"text-xs"}>
                {ruleGroups.map(({ key, label, Icon, value, blocked }) => (
                  <div
                    key={key}
                    className={
                      "flex justify-between gap-12 py-2 px-4 border-b border-nb-gray-920 last:border-b-0"
                    }
                  >
                    <div
                      className={
                        "flex items-start gap-2 font-medium whitespace-nowrap text-nb-gray-100 pt-0.5"
                      }
                    >
                      <Icon
                        size={14}
                        className={blocked ? "text-red-500" : "text-green-500"}
                      />
                      {label}
                    </div>
                    <div
                      className={"max-w-[200px] text-nb-gray-300 text-right"}
                    >
                      {value}
                    </div>
                  </div>
                ))}
              </div>
            </HoverCardContent>
          )}
        </HoverCard>
        <Button
          size={"xs"}
          variant={"secondary"}
          className={"!rounded-l-none !px-2 !h-[34px]"}
          onClick={(e) => {
            e.stopPropagation();
            onConfigure();
          }}
          aria-label="Configure Access Control"
        >
          <Settings size={12} />
        </Button>
      </div>
    </div>
  );
}

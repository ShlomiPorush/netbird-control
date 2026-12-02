// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import { Label } from "@nb/components/Label";
import HelpText from "@nb/components/HelpText";
import Button from "@nb/components/Button";
import { Input } from "@nb/components/Input";
import {
  FlagIcon,
  MinusCircleIcon,
  NetworkIcon,
  PlusIcon,
  ShieldCheckIcon,
  ShieldXIcon,
  WorkflowIcon,
} from "lucide-react";
import {
  SelectDropdown,
  SelectOption,
} from "@nb/components/select/SelectDropdown";
import { CountrySelector } from "@nb/components/ui/CountrySelector";
import { ReverseProxyCrowdSecIPReputation } from "@nb/modules/reverse-proxy/ReverseProxyCrowdSecIPReputation";
import {
  nextRuleId,
  ruleError,
  updateRule,
  type RuleAction,
  type RuleDraft,
  type RuleType,
} from "@/lib/proxyEditor";

const ACTION_OPTIONS: SelectOption[] = [
  {
    label: "Allow Only",
    value: "allow",
    icon: (props) => <ShieldCheckIcon {...props} className="text-green-500" />,
  },
  {
    label: "Block Only",
    value: "block",
    icon: (props) => <ShieldXIcon {...props} className="text-red-500" />,
  },
];

const TYPE_OPTIONS: SelectOption[] = [
  {
    label: "Country",
    value: "country",
    icon: (props) => <FlagIcon {...props} />,
  },
  {
    label: "IP Address",
    value: "ip",
    icon: (props) => <WorkflowIcon {...props} />,
  },
  {
    label: "CIDR Block",
    value: "cidr",
    icon: (props) => <NetworkIcon {...props} />,
  },
];

type Props = {
  rules: RuleDraft[];
  onRulesChange: (rules: RuleDraft[]) => void;
  crowdsec: string;
  onCrowdsecChange: (mode: string) => void;
};

export const ReverseProxyAccessControlRules = ({
  rules,
  onRulesChange,
  crowdsec,
  onCrowdsecChange,
}: Props) => {
  const update = (
    id: number,
    patch: Partial<Pick<RuleDraft, "action" | "type" | "value">>,
  ) =>
    onRulesChange(rules.map((r) => (r.id === id ? updateRule(r, patch) : r)));

  return (
    <div className={"flex-col flex"}>
      <ReverseProxyCrowdSecIPReputation
        value={crowdsec}
        onChange={onCrowdsecChange}
      />
      <div>
        <Label>Access Control Rules</Label>
        <HelpText>
          Define rules to allow or block traffic based on country, IP address,
          or CIDR block.
          <br />
          Block rules always take priority over allow rules.
        </HelpText>
      </div>
      {rules.length > 0 && (
        <div className="flex flex-col gap-4 sm:gap-3 mt-1 mb-4">
          {rules.map((rule, ruleIndex) => {
            const error = ruleError(rule);
            return (
              <div
                key={rule.id}
                className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-0"
                data-testid={`access-rule-${ruleIndex}`}
              >
                <div className="flex min-w-0">
                  <div
                    className="w-1/2 sm:w-[160px] shrink-0 [&_button]:rounded-r-none [&_button]:w-full sm:[&_button]:w-[160px]"
                    data-testid={"access-rule-action"}
                  >
                    <SelectDropdown
                      value={rule.action}
                      onChange={(v) => update(rule.id, { action: v as RuleAction })}
                      options={ACTION_OPTIONS}
                      compact
                    />
                  </div>

                  <div
                    className="w-1/2 sm:w-[160px] shrink-0 -ml-px [&_button]:rounded-l-none sm:[&_button]:rounded-none [&_button]:w-full sm:[&_button]:w-[160px]"
                    data-testid={"access-rule-type"}
                  >
                    <SelectDropdown
                      value={rule.type}
                      onChange={(v) => update(rule.id, { type: v as RuleType })}
                      options={TYPE_OPTIONS}
                      compact
                    />
                  </div>
                </div>

                <div className="flex flex-1 min-w-0 items-center">
                  <div className="flex-1 min-w-0 sm:-ml-px sm:[&_button]:rounded-l-none sm:[&_input]:rounded-l-none">
                    {rule.type === "country" ? (
                      <CountrySelector
                        iconSize={16}
                        popoverWidth={350}
                        truncate
                        value={rule.value}
                        onChange={(v) => update(rule.id, { value: v })}
                      />
                    ) : (
                      <Input
                        placeholder={
                          rule.type === "ip"
                            ? "e.g., 85.203.15.42 or 2001:db8::1"
                            : "e.g., 74.125.0.0/16 or 2001:db8::/64"
                        }
                        value={rule.value}
                        onChange={(e) => update(rule.id, { value: e.target.value })}
                        error={error || undefined}
                        errorTooltip={true}
                        maxWidthClass="w-full"
                        data-testid="access-rule-value"
                      />
                    )}
                  </div>

                  <Button
                    variant="default-outline"
                    className="h-[42px] w-[42px] !px-0 shrink-0 ml-2"
                    onClick={() => onRulesChange(rules.filter((r) => r.id !== rule.id))}
                    aria-label="Remove rule"
                    data-testid="remove-access-rule"
                  >
                    <MinusCircleIcon size={14} />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <Button
        variant="dotted"
        className="w-full"
        size="sm"
        onClick={() =>
          onRulesChange([
            ...rules,
            { id: nextRuleId(), action: "allow", type: "country", value: "" },
          ])
        }
        data-testid="add-access-rule"
      >
        <PlusIcon size={14} />
        Add Rule
      </Button>
    </div>
  );
};

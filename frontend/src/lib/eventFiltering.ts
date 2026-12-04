import type { FilterRule, FilterRuleInput } from './types';

export const FIELD_LABELS: Record<string, string> = {
  any_addr: 'Source or Destination address',
  source_addr: 'Source address',
  destination_addr: 'Destination address',
  source_name: 'Source name',
  destination_name: 'Destination name',
  protocol: 'Protocol',
  direction: 'Direction',
  port: 'Destination port',
};

export const OP_LABELS: Record<string, string> = {
  contains: 'contains',
  equals: 'equals',
  starts_with: 'starts with',
  ends_with: 'ends with',
  regex: 'matches regex',
};

export const PROTOCOLS = ['tcp', 'udp', 'icmp', 'icmpv6', 'gre', 'esp'];
export const DIRECTIONS = ['ingress', 'egress'];

export const fieldLabel = (field: string) => FIELD_LABELS[field] || field;
export const operatorLabel = (operator: string) => OP_LABELS[operator] || operator;

export interface RuleDraft { field: string; operator: string; value: string }

export function ruleDraft(rule: FilterRule | null, fields: string[]): RuleDraft {
  return { field: rule?.field || fields[0] || 'any_addr', operator: rule?.operator || 'contains', value: rule?.value || '' };
}

export function withField(d: RuleDraft, field: string): RuleDraft {
  if (field === 'protocol') return { field, operator: 'equals', value: PROTOCOLS.includes(d.value) ? d.value : 'tcp' };
  if (field === 'direction') return { field, operator: 'equals', value: DIRECTIONS.includes(d.value) ? d.value : 'egress' };
  return { ...d, field };
}

export function ruleFormError(d: RuleDraft): string {
  return d.operator !== 'regex' && !d.value.trim() ? 'Value is required.' : '';
}

export function rulePayload(d: RuleDraft, rule: FilterRule | null): FilterRuleInput {
  return { field: d.field, operator: d.operator, value: d.value.trim(), enabled: rule?.enabled ?? true };
}

export function rulePatch(rule: FilterRule, enabled: boolean): FilterRuleInput {
  return { field: rule.field, operator: rule.operator, value: rule.value, enabled };
}

import { useState } from 'react';
import { Filter } from 'lucide-react';
import { Input } from '@nb/components/Input';
import { SelectDropdown } from '@nb/components/select/SelectDropdown';
import { FormField } from '@/components/access/AccessFormParts';
import { EditorModal, useSubmit } from '@/components/forms/EditorModal';
import {
  DIRECTIONS, PROTOCOLS, fieldLabel, operatorLabel, ruleDraft, ruleFormError, rulePayload, withField, type RuleDraft,
} from '@/lib/eventFiltering';
import { useSaveFilterRule } from '@/lib/mutations';
import type { FilterRule } from '@/lib/types';

export function FilterRuleModal({ rule, fields, operators, onClose }: {
  rule: FilterRule | null;
  fields: string[];
  operators: string[];
  onClose: () => void;
}) {
  const save = useSaveFilterRule();
  const [draft, setDraft] = useState<RuleDraft>(() => ruleDraft(rule, fields));
  const set = (patch: Partial<RuleDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const isProtocol = draft.field === 'protocol';
  const isDirection = draft.field === 'direction';

  const { error, run } = useSubmit(async () => {
    const invalid = ruleFormError(draft);
    if (invalid) throw new Error(invalid);
    await save.mutateAsync({ id: rule?.id, payload: rulePayload(draft, rule) });
    onClose();
  });

  return (
    <EditorModal
      icon={<Filter size={18} />}
      title={rule ? 'Edit Filter Rule' : 'Add Filter Rule'}
      description="Traffic events matching this rule are discarded."
      busy={save.isPending}
      error={error}
      submitLabel="Save"
      submitDisabled={false}
      onSubmit={run}
      onClose={onClose}
      testId="filter-rule-modal"
    >
      <FormField label="Field">
        <SelectDropdown
          value={draft.field}
          onChange={(f) => setDraft((d) => withField(d, f))}
          showSearch
          options={fields.map((f) => ({ value: f, label: fieldLabel(f) }))}
        />
      </FormField>
      {!isProtocol && !isDirection && (
        <FormField label="Operator">
          <SelectDropdown
            value={draft.operator}
            onChange={(operator) => set({ operator })}
            options={operators.map((o) => ({ value: o, label: operatorLabel(o) }))}
          />
        </FormField>
      )}
      <FormField label="Value" help={draft.operator === 'regex' ? 'A case-insensitive regular expression.' : undefined}>
        {isProtocol ? (
          <SelectDropdown value={draft.value} onChange={(value) => set({ value })} options={PROTOCOLS.map((p) => ({ value: p, label: p.toUpperCase() }))} />
        ) : isDirection ? (
          <SelectDropdown value={draft.value} onChange={(value) => set({ value })} options={DIRECTIONS.map((d) => ({ value: d, label: d }))} />
        ) : (
          <Input value={draft.value} onChange={(e) => set({ value: e.target.value })} placeholder="e.g. 100.64.0.10" aria-label="Value" />
        )}
      </FormField>
    </EditorModal>
  );
}

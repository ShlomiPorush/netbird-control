import { useId, useMemo, type ReactNode, type SetStateAction } from 'react';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { Checkbox } from '@nb/components/Checkbox';
import { Input } from '@nb/components/Input';
import { PeerGroupSelector } from '@nb/components/PeerGroupSelector';
import { ToggleSwitch } from '@nb/components/ToggleSwitch';
import type { Group } from '@nb/interfaces/Group';
import { cn } from '@nb/utils/helpers';
import { mergeSelection, resolvedIds } from '@/lib/settingsView';

export function SettingsLoading() {
  return (
    <div className="flex items-center gap-2 py-6 text-sm text-nb-gray-400">
      <Loader2 size={16} className="animate-spin" /> Loading...
    </div>
  );
}

export function Intro({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('text-sm text-nb-gray-400 mb-5', className)}>{children}</p>;
}

export function SettingsPanel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('rounded-lg border border-nb-gray-900 bg-nb-gray-940/40 p-4 min-w-0', className)}>{children}</div>;
}

export function PanelTitle({ title, description, action, className }: { title: ReactNode; description?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('mb-3', className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="text-sm font-medium text-nb-gray-100">{title}</div>
        {action}
      </div>
      {description && <p className="text-[0.82rem] text-nb-gray-400 mt-0.5">{description}</p>}
    </div>
  );
}

export function ToggleRow({ title, help, checked, onChange, disabled, children }: {
  title: ReactNode; help?: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; children?: ReactNode;
}) {
  const id = useId();
  return (
    <div className={cn('py-3.5 first:pt-0 last:pb-0', disabled && 'opacity-50')}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div id={id} className="flex items-center gap-1.5 text-sm font-medium text-nb-gray-100">{title}</div>
          {help && <p className="text-[0.75rem] text-nb-gray-400 mt-0.5">{help}</p>}
        </div>
        <ToggleSwitch size="small" className="mt-0.5" checked={checked} disabled={disabled} onCheckedChange={onChange} aria-labelledby={id} />
      </div>
      {children && <div className="mt-3">{children}</div>}
    </div>
  );
}

export function SubPanel({ disabled, children }: { disabled?: boolean; children: ReactNode }) {
  return (
    <div className={cn('rounded-md border border-nb-gray-900 bg-nb-gray-930/40 px-4 py-4 flex flex-col gap-4', disabled && 'opacity-50 pointer-events-none')}>
      {children}
    </div>
  );
}

export function CheckRow({ checked, onChange, disabled, title, help, boxed, className }: {
  checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; title: ReactNode; help?: ReactNode; boxed?: boolean; className?: string;
}) {
  return (
    <label className={cn('flex items-start gap-3', disabled ? 'cursor-not-allowed' : 'cursor-pointer',
      boxed && 'p-3.5 rounded-md border border-nb-gray-900 bg-nb-gray-930/40', className)}>
      <Checkbox className="mt-0.5" checked={checked} disabled={disabled} onCheckedChange={(v) => onChange(v === true)} />
      <span className="text-sm min-w-0">
        <span className="font-medium text-nb-gray-100">{title}</span>
        {help && <span className="block text-nb-gray-400 text-[0.8rem]">{help}</span>}
      </span>
    </label>
  );
}

export function Feedback({ saved, error, info }: { saved?: boolean; error?: string; info?: string }) {
  return (
    <>
      {saved && <span className="text-sm text-green-600 dark:text-green-500">Saved</span>}
      {info && <span className="text-sm text-nb-gray-300">{info}</span>}
      {error && <span className="text-sm text-red-500">{error}</span>}
    </>
  );
}

export function StatusDot({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-nb-gray-400">
      <span className={cn('h-2 w-2 rounded-full', on ? 'bg-green-500' : 'bg-nb-gray-600')} />
      {children}
    </span>
  );
}

export function IdSelector({ options, ids, onChange, placeholder, searchPlaceholder }: {
  options: { id: string; name: string }[];
  ids: string[];
  onChange: (ids: string[]) => void;
  placeholder: string;
  searchPlaceholder: string;
}) {
  const known = useMemo(() => new Set(options.map((o) => o.id)), [options]);
  const groups = useMemo<Group[]>(() => options.map((o) => ({ id: o.id, name: o.name })), [options]);
  const values = useMemo<Group[]>(() => {
    const names = new Map(options.map((o) => [o.id, o.name]));
    return resolvedIds(ids, known).map((id) => ({ id, name: names.get(id) || id }));
  }, [ids, known, options]);
  const change = (next: SetStateAction<Group[]>) => {
    const list = typeof next === 'function' ? next(values) : next;
    onChange(mergeSelection(ids, list.map((g) => g.id).filter((id): id is string => !!id), known));
  };
  return (
    <PeerGroupSelector
      groups={groups}
      values={values}
      onChange={change}
      showPeerCounter={false}
      showResourceCounter={false}
      placeholder={placeholder}
      placeholderForSearch={searchPlaceholder}
    />
  );
}

export function SecretInput({ value, onChange, locked, placeholder, revealed, onRevealedChange, extra, className }: {
  value: string;
  onChange: (v: string) => void;
  locked?: boolean;
  placeholder: string;
  revealed: boolean;
  onRevealedChange: (v: boolean) => void;
  extra?: ReactNode;
  className?: string;
}) {
  const typed = !!value && !locked;
  return (
    <Input
      type={revealed && !locked ? 'text' : 'password'}
      autoComplete="new-password"
      value={locked ? '' : value}
      onChange={(e) => { if (!e.target.value) onRevealedChange(false); onChange(e.target.value); }}
      placeholder={placeholder}
      disabled={locked}
      className={className}
      customSuffix={typed ? (
        <span className="flex items-center gap-2 select-auto">
          <button type="button" onClick={() => onRevealedChange(!revealed)} title={revealed ? 'Hide' : 'Show'}
            className="hover:text-nb-gray-100 dark:hover:text-white transition-all">
            {revealed ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
          {extra}
        </span>
      ) : undefined}
    />
  );
}

import { useState, type ReactNode } from 'react';
import { Copy, Check } from 'lucide-react';
import { cn } from '@/lib/cn';

export async function copyText(value: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      return copyWithTextarea(value);
    }
  }
  return copyWithTextarea(value);
}

function copyWithTextarea(value: string): boolean {
  const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const host = active?.closest<HTMLElement>('[role="dialog"], [role="alertdialog"]') ?? document.body;
  const ta = document.createElement('textarea');
  ta.value = value;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.top = '0';
  ta.style.left = '0';
  ta.style.opacity = '0';
  host.appendChild(ta);
  ta.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    host.removeChild(ta);
    active?.focus({ preventScroll: true });
  }
}

/** A small icon button that copies `value` to the clipboard, with a brief check on success. */
export function CopyButton({ value, className, title = 'Copy', size = 13 }: { value: string; className?: string; title?: string; size?: number }) {
  const [done, setDone] = useState(false);
  const onCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (!(await copyText(value))) return;
    setDone(true);
    setTimeout(() => setDone(false), 1200);
  };
  return (
    <button
      type="button"
      onClick={onCopy}
      title={done ? 'Copied!' : title}
      aria-label={done ? 'Copied' : title}
      className={cn('inline-flex items-center justify-center text-nb-gray-400 hover:text-netbird transition-colors', className)}
    >
      {done ? <Check size={size} className="text-green-500" /> : <Copy size={size} />}
    </button>
  );
}

/**
 * Wraps a value with a copy icon that appears on hover (and on keyboard focus).
 * Children render the visible value; `value` is what gets copied.
 */
export function Copyable({ value, children, className }: { value: string; children: ReactNode; className?: string }) {
  if (!value) return <>{children}</>;
  return (
    <span className={cn('group/copy inline-flex items-center gap-1.5 max-w-full', className)}>
      {children}
      <CopyButton value={value} className="opacity-0 group-hover/copy:opacity-100 focus:opacity-100 shrink-0" />
    </span>
  );
}

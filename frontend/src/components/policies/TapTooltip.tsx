import type { ReactNode } from 'react';
import FullTooltip from '@nb/components/FullTooltip';
import { Popover, PopoverContent, PopoverTrigger } from '@nb/components/Popover';
import { useTapInsteadOfHover } from '@/lib/useTapInsteadOfHover';

export function TapTooltip({ content, label, children }: { content: ReactNode; label: string; children: ReactNode }) {
  const tap = useTapInsteadOfHover();
  if (tap) {
    return (
      <span className="inline-flex" onClick={(e) => e.stopPropagation()}>
        <Popover>
          <PopoverTrigger asChild>
            <button type="button" className="inline-flex text-left" aria-label={label}>
              {children}
            </button>
          </PopoverTrigger>
          <PopoverContent side="top" className="w-auto max-w-[90vw]">
            {content}
          </PopoverContent>
        </Popover>
      </span>
    );
  }
  return (
    <FullTooltip content={content} interactive={false}>
      <span className="inline-flex" aria-label={label}>{children}</span>
    </FullTooltip>
  );
}

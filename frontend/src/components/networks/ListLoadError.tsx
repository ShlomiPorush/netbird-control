import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import { AlertTriangle, RefreshCcw } from 'lucide-react';

export function ListLoadError({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <Callout
      variant="error"
      className="mt-6"
      icon={<AlertTriangle size={14} className="shrink-0 relative top-[3px]" />}
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="min-w-0 flex-1">{`The ${what} of this network couldn't be loaded from NetBird. Refresh to try again.`}</span>
        <Button variant="secondary" size="xs" onClick={onRetry}>
          <RefreshCcw size={12} />
          Refresh
        </Button>
      </div>
    </Callout>
  );
}

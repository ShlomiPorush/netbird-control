import { AlertCircle } from 'lucide-react';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import { errorStatus, loadErrorText } from '@/lib/trafficEvents';

export function LoadErrorCallout({ error, noun = 'events', onRetry, retrying, testId, className = 'p-default pt-4' }: {
  error: unknown;
  noun?: string;
  onRetry: () => void;
  retrying: boolean;
  testId: string;
  className?: string;
}) {
  return (
    <div className={className} data-testid={`${testId}-error`} data-status={errorStatus(error) ?? ''}>
      <Callout variant="error" icon={<AlertCircle size={14} className="shrink-0 relative top-[3px]" />}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span>{loadErrorText(error, noun)}</span>
          <Button variant="secondary" size="xs" onClick={onRetry} disabled={retrying} data-testid={`${testId}-retry`}>
            {retrying ? 'Retrying…' : 'Retry'}
          </Button>
        </div>
      </Callout>
    </div>
  );
}

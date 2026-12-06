import type { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import SquareIcon from '@nb/components/SquareIcon';
import GetStartedTest from '@nb/components/ui/GetStartedTest';
import MSPIcon from '@nb/assets/icons/MSPIcon';
import { LoadErrorCallout } from '@/components/common/LoadErrorCallout';
import { useMspStatus } from '@/lib/queries';

export function MspGate({ children }: { children: ReactNode }) {
  const status = useMspStatus();

  if (status.isLoading) {
    return (
      <div className="flex items-center justify-center py-16 text-nb-gray-400" data-testid="msp-status-loading">
        <Loader2 size={20} className="animate-spin" />
      </div>
    );
  }
  if (status.error) {
    return (
      <LoadErrorCallout
        error={status.error}
        noun="the MSP status"
        onRetry={() => void status.refetch()}
        retrying={status.isFetching}
        testId="msp-status"
      />
    );
  }
  if (!status.data?.available) {
    return (
      <div className="p-default" data-testid="msp-not-enabled">
        <GetStartedTest
          icon={<SquareIcon icon={<MSPIcon size={20} className="fill-nb-gray-200" />} color="gray" size="large" />}
          title="MSP Not Enabled"
          description="This NetBird account is not an activated MSP. The MSP portal is a NetBird Cloud feature - contact NetBird to enable it."
        />
      </div>
    );
  }
  return <>{children}</>;
}

import { useState } from 'react';
import { useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { AlertTriangle, RefreshCcw } from 'lucide-react';
import ReverseProxyIcon from '@nb/assets/icons/ReverseProxyIcon';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import SquareIcon from '@nb/components/SquareIcon';
import GetStartedTest from '@nb/components/ui/GetStartedTest';
import { api } from '@/lib/api';
import type { ReverseProxyStatus } from '@/lib/types';

export function useProxyStatusRefresh(alsoDomains = false) {
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    try {
      qc.setQueryData(['reverse-proxy-status'], await api.post<ReverseProxyStatus>('/api/reverse-proxy-status/refresh', {}));
    } catch {
      await qc.invalidateQueries({ queryKey: ['reverse-proxy-status'] });
    }
    if (alsoDomains) await qc.invalidateQueries({ queryKey: ['reverse-proxy-domains'] });
    setRefreshing(false);
  };
  return { refresh, refreshing };
}

export type ProxyPageState = 'loading' | 'unavailable' | 'unreachable' | 'ready';

export function proxyPageState(status: UseQueryResult<ReverseProxyStatus>): ProxyPageState {
  if (status.isPending) return 'loading';
  if (!status.data || status.data.readError) return 'unreachable';
  if (!status.data.available) return 'unavailable';
  return 'ready';
}

export function ProxyNotAvailable() {
  return (
    <GetStartedTest
      icon={<SquareIcon icon={<ReverseProxyIcon className="text-nb-gray-200" size={20} />} color="gray" size="large" />}
      title="Reverse Proxy Not Available"
      description="This NetBird account has no reverse-proxy (ingress) feature - it's available on NetBird Cloud only."
    />
  );
}

export function ProxyUnreachableCallout({ onRefresh, refreshing }: { onRefresh: () => void; refreshing: boolean }) {
  return (
    <div className="p-default pb-2">
      <Callout variant="error" icon={<AlertTriangle size={14} className="shrink-0 relative top-[3px]" />} className="max-w-xl" data-testid="proxy-unreachable">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span>NetBird couldn&apos;t be reached. Refresh to try again.</span>
          <Button variant="secondary" size="xs" onClick={onRefresh} disabled={refreshing}>
            <RefreshCcw size={12} className={refreshing ? 'animate-spin' : undefined} />
            Refresh
          </Button>
        </div>
      </Callout>
    </div>
  );
}

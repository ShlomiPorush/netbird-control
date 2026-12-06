import { formatTimestamp } from '@/lib/logfmt';
import type { IngestionProblem } from '@/lib/types';
import { useIngestionHealth } from '@/lib/queries';

export const INGESTION_SETTINGS_PATH = '/settings?tab=webhook';

export function ingestionProblemText(p: IngestionProblem): { title: string; detail: string } {
  if (p.kind === 'webhook_silent') {
    return {
      title: `No Webhook Deliveries For ${p.hours} Hours`,
      detail: `No NetBird event reached this app since ${p.since ? formatTimestamp(p.since) : 'tracking began'}. Check the Event Streaming integration and anything in front of /api/webhook.`,
    };
  }
  const which = p.kind === 'traffic_pull_error' ? 'Traffic' : 'Audit';
  return {
    title: `${which} Events API Pull Failing`,
    detail: `${p.since ? `Last run ${formatTimestamp(p.since)}: ` : ''}${p.error}`,
  };
}

export function useIngestionAttention(enabled: boolean) {
  const query = useIngestionHealth(enabled);
  const problems = query.data?.problems || [];
  const unavailable = enabled && query.isError;
  const checking = enabled && query.isPending;
  return { problems, unavailable, checking, settled: !enabled || query.isSuccess, count: problems.length + (unavailable ? 1 : 0) };
}

import { Link } from 'react-router-dom';
import { AlertTriangle, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import { formatTimestamp } from '@/lib/logfmt';
import type { IngestionProblem } from '@/lib/types';
import { Badge } from '@/components/ui';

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

export function IngestionProblemRows({ problems, unavailable, rowClass, neutralRowClass }: { problems: IngestionProblem[]; unavailable: boolean; rowClass: string; neutralRowClass: string }) {
  return (
    <>
      {problems.map((p) => {
        const { title, detail } = ingestionProblemText(p);
        return (
          <Link key={`ingest-${p.kind}`} to={INGESTION_SETTINGS_PATH} className={cn(rowClass)}>
            <AlertTriangle size={15} className="shrink-0 text-red-500" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm text-nb-gray-800 dark:text-nb-gray-100 sm:truncate">{title}</span>
              <span className="block text-[0.74rem] text-red-500 truncate" title={detail}>{detail}</span>
            </span>
            <Badge tone="red">Ingestion</Badge>
            <ChevronRight size={14} className="text-nb-gray-400" />
          </Link>
        );
      })}
      {unavailable && (
        <Link to={INGESTION_SETTINGS_PATH} className={cn(neutralRowClass)}>
          <AlertTriangle size={15} className="shrink-0 text-amber-500" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm text-nb-gray-800 dark:text-nb-gray-100 truncate">Event Ingestion Status Unavailable</span>
            <span className="block text-[0.74rem] text-nb-gray-500 truncate">The app could not check whether NetBird events are arriving.</span>
          </span>
          <ChevronRight size={14} className="text-nb-gray-400" />
        </Link>
      )}
    </>
  );
}

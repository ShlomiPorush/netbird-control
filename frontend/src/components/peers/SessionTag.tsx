import { Clock3 } from 'lucide-react';
import { cn } from '@/lib/cn';
import { formatTimestamp } from '@/lib/logfmt';
import type { Peer } from '@/lib/types';

function timeLeft(ms: number): string {
  if (ms <= 0) return 'Due Now';
  if (ms < 3600_000) return `${Math.max(1, Math.round(ms / 60000))}m Left`;
  if (ms < 86400_000) return `${Math.round(ms / 3600_000)}h Left`;
  return `${Math.round(ms / 86400_000)}d Left`;
}

export function SessionTag({ peer, className }: { peer: Peer; className?: string }) {
  if (peer.kind !== 'user-device') return null;
  const base = 'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[0.68rem] font-medium whitespace-nowrap';
  if (peer.login_expired) {
    return (
      <span className={cn(base, 'border-red-500/30 bg-red-500/10 text-red-500', className)}>
        <Clock3 size={10} /> Session Expired
      </span>
    );
  }
  if (!peer.session_expires_at) return null;
  const ms = new Date(peer.session_expires_at).getTime() - Date.now();
  const soon = ms < 86400_000;
  return (
    <span
      title={`Session expires ${formatTimestamp(peer.session_expires_at)}`}
      className={cn(
        base,
        soon
          ? 'border-yellow-500/30 bg-yellow-500/10 text-yellow-600 dark:text-yellow-400'
          : 'border-nb-gray-200 bg-nb-gray-100 text-nb-gray-500 dark:border-nb-gray-800 dark:bg-nb-gray-900',
        className,
      )}
    >
      <Clock3 size={10} /> Session {timeLeft(ms)}
    </span>
  );
}

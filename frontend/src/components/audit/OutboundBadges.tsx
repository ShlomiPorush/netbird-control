import { Mail, Send } from 'lucide-react';
import Badge from '@nb/components/Badge';
import { featureLabel } from '@/lib/auditPages';
import type { OutboundEntry } from '@/lib/types';

export function ChannelBadge({ channel }: { channel: OutboundEntry['channel'] }) {
  return channel === 'email'
    ? <Badge variant="blue-darker" size="xs" className="inline-flex"><Mail size={12} /> Email</Badge>
    : <Badge variant="netbird" size="xs" className="inline-flex"><Send size={12} /> Telegram</Badge>;
}

export function OutcomeBadge({ row }: { row: OutboundEntry }) {
  return row.ok
    ? <Badge variant="green" size="xs" className="inline-flex">Sent</Badge>
    : (
      <Badge variant="red" size="xs" className="inline-flex max-w-[16rem]">
        <span className="truncate" title={row.error}>Failed{row.error ? ` - ${row.error}` : ''}</span>
      </Badge>
    );
}

export function FeatureBadge({ feature }: { feature: string }) {
  return feature ? <Badge variant="gray" size="xs" className="inline-flex">{featureLabel(feature)}</Badge> : <span className="text-nb-gray-500">-</span>;
}

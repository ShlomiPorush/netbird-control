import type { ReactNode } from 'react';
import { formatBytes } from '@/lib/logfmt';
import type { LogEvent } from '@/lib/types';

interface WebConnectionRecord { kind?: string; missed?: number; action?: string; name?: string; size?: number; complete?: boolean }

function webConnectionRecord(raw: unknown): WebConnectionRecord {
  const remoteAccess = raw && typeof raw === 'object' ? (raw as { remoteAccess?: unknown }).remoteAccess : undefined;
  if (!remoteAccess || typeof remoteAccess !== 'object') return {};
  const { kind, missed, action, name, size, complete } = remoteAccess as Record<string, unknown>;
  return {
    kind: typeof kind === 'string' ? kind : undefined,
    missed: typeof missed === 'number' && missed > 0 ? missed : undefined,
    action: typeof action === 'string' ? action : undefined,
    name: typeof name === 'string' ? name : undefined,
    size: typeof size === 'number' ? size : undefined,
    complete: complete === false ? false : undefined,
  };
}

const FILE_ACTIONS: Record<string, string> = {
  saved: 'saved',
  downloaded: 'copied to a computer',
  uploaded: 'received from a computer',
  deleted: 'deleted',
};

function webFileSentence(record: WebConnectionRecord, mark: (text: string) => ReactNode) {
  const size = record.size !== undefined ? <> ({formatBytes(record.size)})</> : null;
  const action = record.action === 'downloaded' && record.complete === false
    ? 'partly copied to a computer'
    : FILE_ACTIONS[record.action || ''] || 'changed';
  return <>Remote Browser {action} {mark(record.name || 'a file')}{size}</>;
}

export function appTrafficSentence(row: LogEvent, mark: (text: string) => ReactNode): ReactNode | null {
  const isStart = row.message === 'TYPE_START';
  const dstAddr = String(row.destination_addr || '');
  const dstName = String(row.destination_name || '');
  const reference = String(row.reference || '');

  if (reference === 'remote-access:web-connection') {
    const record = webConnectionRecord(row.raw_json);
    if (record.kind === 'gap') {
      return <>Remote Browser connections not recorded{record.missed ? ` (${record.missed} missed)` : ''}</>;
    }
    if (record.kind === 'file') return webFileSentence(record, mark);
    return (
      <>
        Remote Browser connected to {mark(dstName || dstAddr || 'unknown')}
        {dstName && dstAddr && dstName !== dstAddr ? <> ({dstAddr})</> : null}
      </>
    );
  }
  if (reference === 'remote-access:web') {
    return isStart ? <>Remote Browser session opened</> : <>Remote Browser session ended</>;
  }
  if (row.source_type === 'BROWSER_GATEWAY') {
    const kind = reference.endsWith(':ssh') ? 'SSH' : 'RDP';
    return isStart
      ? <>Browser {kind} session opened to {mark(dstName || dstAddr)}{dstName && dstAddr ? <> ({dstAddr})</> : null}</>
      : <>Browser {kind} session to {mark(dstName || dstAddr)} ended</>;
  }
  return null;
}

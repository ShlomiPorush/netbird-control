import { copyText } from '@/components/ui/CopyButton';

export interface PolicyClipboardData {
  name?: string;
  description?: string;
  enabled?: boolean;
  sources?: string[];
  destinations?: string[];
  protocol?: string;
  ports?: string[];
  bidirectional?: boolean;
  postureChecks?: string[];
}

const TAG = 'nbdPolicy';

export async function writePolicyClipboard(d: PolicyClipboardData): Promise<void> {
  if (!(await copyText(JSON.stringify({ [TAG]: 1, ...d }, null, 2)))) throw new Error('The clipboard is not available.');
}

export async function readPolicyClipboard(): Promise<PolicyClipboardData | null> {
  try {
    const p = JSON.parse(await navigator.clipboard.readText());
    return p && p[TAG] === 1 ? (p as PolicyClipboardData) : null;
  } catch {
    return null;
  }
}

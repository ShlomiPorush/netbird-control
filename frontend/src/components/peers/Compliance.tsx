interface ComplianceFields {
  force_approved?: boolean;
  bypass_expires_at?: string | null;
  bypass_temp_device?: boolean;
  login_expired?: boolean;
  approval_required?: boolean;
  disapproval_reason?: string;
}

export interface Compliance { tone: 'amber' | 'red'; message: string; reason?: string; expiresAt?: string; tempDevice?: boolean }

export function complianceInfo(p: ComplianceFields): Compliance | null {
  const reason = (p.approval_required && p.disapproval_reason) || undefined;
  if (p.force_approved) return { tone: 'amber', message: 'This peer has compliance bypassed by an administrator. The bypass will be automatically removed when the device becomes compliant.', reason: p.disapproval_reason || undefined, expiresAt: p.bypass_expires_at || undefined, tempDevice: !!p.bypass_temp_device };
  if (p.login_expired) {
    return p.approval_required
      ? { tone: 'red', message: 'This peer is not compliant and cannot connect until compliance is restored or bypassed (its login has also expired).', reason }
      : { tone: 'red', message: 'This peer’s login has expired. Re-authenticate from the NetBird client on the device to bring it back online.' };
  }
  if (p.approval_required) return { tone: 'red', message: 'This peer is not compliant and cannot connect until compliance is restored or bypassed.', reason };
  return null;
}

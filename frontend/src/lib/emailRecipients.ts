export function isPlausibleEmail(s: unknown): boolean {
  if (typeof s !== 'string' || s.length > 254) return false;
  if (/\s/.test(s)) return false;
  const at = s.indexOf('@');
  if (at < 1 || at !== s.lastIndexOf('@')) return false;
  const domain = s.slice(at + 1);
  const dot = domain.indexOf('.', 1);
  return dot !== -1 && dot < domain.length - 1;
}

export const INVALID_EMAIL_TEXT = 'Enter a valid email address.';

export function addRecipient(emails: string[], draft: string): { emails: string[]; error: string } {
  const value = draft.trim().toLowerCase();
  if (!value) return { emails, error: '' };
  if (!isPlausibleEmail(value)) return { emails, error: INVALID_EMAIL_TEXT };
  return { emails: emails.includes(value) ? emails : [...emails, value], error: '' };
}

export function recipientsText(emails: string[]): string {
  if (!emails.length) return 'No recipients';
  return emails.length === 1 ? '1 recipient' : `${emails.length} recipients`;
}

export function sameRecipients(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((email, i) => email === b[i]);
}

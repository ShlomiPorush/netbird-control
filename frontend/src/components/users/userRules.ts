import type { Viewer } from '@/lib/types';

export type UserStatusKey = 'active' | 'pending' | 'invited' | 'blocked' | 'unknown';

export interface UserStatus {
  key: UserStatusKey;
  label: string;
  dot: string;
}

interface StatusFields {
  status?: string;
  is_blocked?: boolean;
  pending_approval?: boolean;
}

export function userStatus(u: StatusFields): UserStatus {
  const status = (u.status || '').toLowerCase();
  if (u.is_blocked || status === 'blocked') return { key: 'blocked', label: 'Blocked', dot: 'bg-red-500' };
  if (u.pending_approval) return { key: 'pending', label: 'Pending', dot: 'bg-netbird' };
  if (status === 'invited') return { key: 'invited', label: 'Invited', dot: 'bg-yellow-400' };
  if (status === 'active') return { key: 'active', label: 'Active', dot: 'bg-green-500' };
  return { key: 'unknown', label: u.status || 'Unknown', dot: 'bg-gray-400' };
}

interface IdentityFields {
  id: string;
  email?: string;
}

export function isViewerUser(u: IdentityFields, viewer: Viewer) {
  const email = (viewer.email || '').toLowerCase();
  return (!!email && (u.email || '').toLowerCase() === email) || (!!viewer.user_id && u.id === viewer.user_id);
}

export function userLabel(u: { id: string; name?: string; email?: string }) {
  if (u.name && u.email) return `${u.name} (${u.email})`;
  return u.name || u.email || u.id;
}

export function isOwner(u: { role?: string }) {
  return (u.role || '').toLowerCase() === 'owner';
}

export function neverLoggedIn(lastLogin?: string) {
  if (!lastLogin) return true;
  const date = new Date(lastLogin);
  return Number.isNaN(date.getTime()) || date.getFullYear() < 2000;
}

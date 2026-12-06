import type { NetworkGrant } from '@/lib/types';

export interface GrantSelection {
  edit: string[];
  view: string[];
  grantable: string[];
  policySources: string[];
}

export function selectionFrom(grants: NetworkGrant[]): GrantSelection {
  const edits = grants.filter((g) => g.access === 'edit');
  return {
    edit: edits.map((g) => g.id),
    view: grants.filter((g) => g.access === 'view').map((g) => g.id),
    grantable: grants.filter((g) => g.access === 'source').map((g) => g.id),
    policySources: edits.filter((g) => g.policySource !== false).map((g) => g.id),
  };
}

export function withEditGroups(sel: GrantSelection, nextEdit: string[]): GrantSelection {
  const prev = new Set(sel.edit);
  const added = nextEdit.filter((id) => !prev.has(id));
  return { ...sel, edit: nextEdit, policySources: [...sel.policySources.filter((id) => nextEdit.includes(id)), ...added] };
}

export type GrantPayload = { id: string; access: NetworkGrant['access']; policySource?: boolean };

export function grantsPayload(sel: GrantSelection): GrantPayload[] {
  const editSet = new Set(sel.edit);
  const viewSet = new Set(sel.view);
  return [
    ...sel.edit.map((id) => ({ id, access: 'edit' as const, policySource: sel.policySources.includes(id) })),
    ...sel.view.filter((id) => !editSet.has(id)).map((id) => ({ id, access: 'view' as const })),
    ...sel.grantable.filter((id) => !editSet.has(id) && !viewSet.has(id)).map((id) => ({ id, access: 'source' as const })),
  ];
}

export function networkAccessSortKey(grants: NetworkGrant[] | undefined): string {
  return grants?.length ? grants.map((g) => g.name).join(', ').toLowerCase() : 'admins only';
}

import { useMemo, type SetStateAction } from 'react';
import type { Group } from '@nb/interfaces/Group';
import { useGroups } from '@/lib/queries';

export function useGroupOptions(): Group[] | undefined {
  const { data } = useGroups();
  return useMemo(
    () => data?.map((g) => ({ id: g.id, name: g.name, peers_count: g.peers_count, resources_count: g.resources_count, issued: g.issued as Group['issued'] })),
    [data],
  );
}

export function groupsForIds(ids: string[], options: Group[] | undefined): Group[] {
  return ids.map((id) => options?.find((g) => g.id === id) ?? { id, name: id });
}

export function useGroupIdPicker(ids: string[], setIds: (next: string[]) => void) {
  const groups = useGroupOptions();
  const values = useMemo(() => groupsForIds(ids, groups), [ids, groups]);
  const onChange = (next: SetStateAction<Group[]>) => {
    const list = typeof next === 'function' ? next(values) : next;
    setIds(list.flatMap((g) => (g.id ? [g.id] : [])));
  };
  return { groups, values, onChange };
}

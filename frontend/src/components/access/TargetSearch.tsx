import { useState } from 'react';
import { Search } from 'lucide-react';
import { useRequestTargetSearch } from '@/lib/queries';
import { useDebounced } from '@/lib/useDebounced';
import type { GrantTarget } from '@/lib/types';
import { Input } from '@nb/components/Input';
import { TARGET_META } from '@/components/access/targets';
import { targetScopeKey } from '@/lib/accessManagement';

export function TargetSearch({
  chosen, onPick, placeholder = 'Search resources, networks or access profiles…', types, onEnterFree, forRequest = false, initialQuery = '',
}: {
  chosen: GrantTarget[];
  onPick: (t: GrantTarget) => void;
  placeholder?: string;
  types?: string[];
  onEnterFree?: (text: string) => void;
  forRequest?: boolean;
  initialQuery?: string;
}) {
  const [q, setQ] = useState(initialQuery);
  const dq = useDebounced(q);
  const { data, isFetching } = useRequestTargetSearch(dq, true, forRequest);
  const results = (data?.results || [])
    .filter((r) => !types || types.includes(r.type))
    .filter((r) => !chosen.some((c) => targetScopeKey(c) === targetScopeKey(r)));
  const open = dq.trim().length >= 2;
  return (
    <div>
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} autoComplete="off"
        icon={<Search size={15} />}
        onKeyDown={(e) => { if (e.key === 'Enter' && onEnterFree && q.trim()) { onEnterFree(q.trim()); setQ(''); } }} />
      {open && (
        <div className="nb-scroll mt-1 rounded-md border border-nb-gray-700 dark:border-nb-gray-800 divide-y divide-nb-gray-900 max-h-64 overflow-y-auto">
          {!results.length ? (
            <div className="px-3 py-2.5 text-sm text-nb-gray-400 dark:text-nb-gray-250">
              {isFetching ? 'Searching…' : onEnterFree ? 'No matches - press Enter to check it as an address (IP or host, optional :port).' : 'No matches - try another name.'}
            </div>
          ) : results.map((r) => (
            <button key={targetScopeKey(r)} type="button" onClick={() => onPick({ type: r.type, id: r.id, name: r.name, networkId: r.networkId, resourceType: r.resourceType, groupId: r.groupId, access: r.access })}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-nb-gray-930 dark:hover:bg-nb-gray-900/50">
              <span className="text-nb-gray-500 dark:text-nb-gray-200">{TARGET_META[r.type].icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-nb-gray-250 dark:text-nb-gray-100">{r.name}</span>
                {r.subtitle && <span className="block truncate text-[0.76rem] text-nb-gray-400 dark:text-nb-gray-250">{r.subtitle}</span>}
              </span>
              <span className="text-[0.66rem] uppercase text-nb-gray-500 dark:text-nb-gray-200 whitespace-nowrap">{r.access ? 'Ports Only' : TARGET_META[r.type].label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

import { useState } from 'react';
import { SearchIcon } from 'lucide-react';
import { Input } from '@nb/components/Input';
import { TARGET_META } from '@/components/access/targets';
import { useRequestTargetSearch } from '@/lib/queries';
import { resultToTarget, targetSignature, unpickedResults } from '@/lib/requestAccess';
import type { GrantTarget } from '@/lib/types';
import { useDebounced } from '@/lib/useDebounced';

export function NbTargetSearch({ chosen, onPick }: { chosen: GrantTarget[]; onPick: (t: GrantTarget) => void }) {
  const [query, setQuery] = useState('');
  const debounced = useDebounced(query);
  const { data, isFetching } = useRequestTargetSearch(debounced, true);
  const results = unpickedResults(data?.results || [], chosen);
  const showResults = debounced.trim().length >= 2;
  return (
    <div>
      <Input
        icon={<SearchIcon size={14} />}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search resources, networks or access profiles..."
        aria-label="Search resources, networks or access profiles"
        data-testid="request-target-search"
      />
      {showResults && (
        <div className="mt-2 rounded-md border border-nb-gray-900 bg-nb-gray-940/40 divide-y divide-nb-gray-900 max-h-64 overflow-y-auto">
          {!results.length ? (
            <div className="px-3 py-2.5 text-sm text-nb-gray-400">{isFetching ? 'Searching...' : 'No matches - try another name.'}</div>
          ) : results.map((r) => (
            <button
              key={targetSignature(r)}
              type="button"
              onClick={() => onPick(resultToTarget(r))}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-nb-gray-900/60 transition-colors"
              data-testid="request-target-result"
            >
              <span className="shrink-0 text-nb-gray-400">{TARGET_META[r.type].icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-nb-gray-100">{r.name}</span>
                {r.subtitle && <span className="block truncate text-xs text-nb-gray-400">{r.subtitle}</span>}
              </span>
              <span className="shrink-0 text-[0.66rem] uppercase tracking-wide text-nb-gray-400 whitespace-nowrap">{r.access ? 'Ports Only' : TARGET_META[r.type].label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

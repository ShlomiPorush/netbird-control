import type { ReactNode } from 'react';
import { Code2 } from 'lucide-react';
import Paragraph from '@nb/components/Paragraph';
import SquareIcon from '@nb/components/SquareIcon';
import { SelectDropdown } from '@nb/components/select/SelectDropdown';
import GetStartedTest from '@nb/components/ui/GetStartedTest';
import { LoadErrorCallout } from '@/components/common/LoadErrorCallout';
import { LogLoader, useSettledDelay } from '@/components/common/LogLoader';
import type { Choice } from '@/lib/auditPages';
import { errorStatus } from '@/lib/trafficEvents';

export function AuditPageHeader({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="p-default py-6">
      <h1>{title}</h1>
      <Paragraph>{children}</Paragraph>
    </div>
  );
}

export function AuditEmptyCard({ icon, title, description }: { icon: ReactNode; title: string; description: string }) {
  return (
    <div data-testid="audit-empty">
      <GetStartedTest
        icon={<SquareIcon icon={icon} color="gray" size="large" />}
        title={title}
        description={description}
      />
    </div>
  );
}

type QueryState = {
  isLoading: boolean;
  isError: boolean;
  isFetching: boolean;
  error: unknown;
  refetch: () => unknown;
};

export function useAuditBody({ query, rowCount, hasFilters, loaderLabel, noun, emptyCard }: {
  query: QueryState;
  rowCount: number;
  hasFilters: boolean;
  loaderLabel: string;
  noun: string;
  emptyCard: ReactNode;
}) {
  const loader = useSettledDelay(query.isLoading);
  if (loader.visible) {
    return {
      showRows: false,
      tableHasFilters: false,
      aboveRows: null,
      getStartedCard: (
        <div className="nb-legacy p-default">
          <LogLoader done={loader.done} label={loaderLabel} />
        </div>
      ),
    };
  }
  const refused = errorStatus(query.error) === 403;
  const shown = refused ? 0 : rowCount;
  const errorBox = query.isError ? (
    <LoadErrorCallout error={query.error} noun={noun} onRetry={() => { query.refetch(); }} retrying={query.isFetching} testId="audit" />
  ) : null;
  if (errorBox && !shown) return { showRows: false, tableHasFilters: false, aboveRows: null, getStartedCard: errorBox };
  return { showRows: shown > 0, tableHasFilters: hasFilters, aboveRows: errorBox, getStartedCard: emptyCard };
}

export function ToolbarSelect({ value, onChange, options, testId, width = 220 }: {
  value: string;
  onChange: (value: string) => void;
  options: Choice[];
  testId: string;
  width?: number;
}) {
  return (
    <div style={{ width }} className="max-w-full">
      <SelectDropdown
        value={value}
        onChange={onChange}
        options={options}
        popoverWidth={width}
        data-testid={testId}
      />
    </div>
  );
}

export function RawButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      title="View raw"
      aria-label="View raw"
      data-testid="audit-raw"
      className="text-nb-gray-400 hover:text-netbird shrink-0"
    >
      <Code2 size={15} />
    </button>
  );
}

export function metaEntries(meta: unknown): [string, unknown][] {
  return meta && typeof meta === 'object' && !Array.isArray(meta) ? Object.entries(meta as Record<string, unknown>) : [];
}

export function MetaRows({ meta }: { meta: [string, unknown][] }) {
  if (!meta.length) return null;
  return (
    <div className="flex flex-col gap-1 border-t border-nb-gray-900 pt-2 mt-1" data-testid="audit-meta">
      {meta.map(([k, v]) => {
        const val = String(v);
        return (
          <div key={k} title={`${k}: ${val}`} className="text-[0.75rem] leading-relaxed break-all line-clamp-3 text-nb-gray-300">
            <span className="text-nb-gray-400">{k}: </span>{val}
          </div>
        );
      })}
    </div>
  );
}

import { useSearchParams } from 'react-router-dom';

export function useUrlTab<T extends string>(valid: readonly T[], def: T): [T, (t: T) => void] {
  const [params, setParams] = useSearchParams();
  const current = params.get('tab');
  const tab = current && (valid as readonly string[]).includes(current) ? (current as T) : def;
  const select = (t: T) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', t);
      return next;
    }, { replace: true });
  };
  return [tab, select];
}

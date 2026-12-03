import { useCallback, useEffect, useRef, useState } from 'react';

export const SEARCH_DELAY_MS = 800;

export function useSearchText(apply: (value: string) => void, delay = SEARCH_DELAY_MS) {
  const [text, setTextState] = useState('');
  const applied = useRef('');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const applyRef = useRef(apply);
  applyRef.current = apply;

  const setText = useCallback((value: string) => {
    setTextState(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (value === applied.current) return;
      applied.current = value;
      applyRef.current(value);
    }, delay);
  }, [delay]);

  const clear = useCallback(() => {
    clearTimeout(timer.current);
    applied.current = '';
    setTextState('');
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  return { text, setText, clear };
}

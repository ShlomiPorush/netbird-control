import { useEffect, useState } from 'react';

const NO_HOVER = '(hover: none)';

function matches(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(NO_HOVER).matches;
}

export function useTapInsteadOfHover(): boolean {
  const [tap, setTap] = useState(matches);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(NO_HOVER);
    const update = () => setTap(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return tap;
}

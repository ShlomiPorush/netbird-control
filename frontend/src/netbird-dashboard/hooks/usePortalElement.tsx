// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import { useLayoutEffect, useRef, useState } from "react";

export function usePortalElement<Element>() {
  const ref = useRef<Element>(null);
  const [portalTarget, setPortalTarget] = useState<Element | null>(null);

  useLayoutEffect(() => {
    setPortalTarget(ref.current);
  }, []);

  return { ref, portalTarget, setPortalTarget };
}

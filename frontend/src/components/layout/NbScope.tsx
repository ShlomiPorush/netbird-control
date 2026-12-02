import { TooltipProvider } from '@nb/components/Tooltip';
import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { SkeletonTheme } from 'react-loading-skeleton';
import 'react-loading-skeleton/dist/skeleton.css';
import { NbPortalContainerContext } from './nbPortal';

export function NbScope({ children }: { children: ReactNode }) {
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  return (
    <>
      <NbPortalContainerContext.Provider value={container}>
        <TooltipProvider delayDuration={0}>
          <SkeletonTheme baseColor="rgb(var(--skeleton-base))" highlightColor="rgb(var(--skeleton-highlight))">
            {container && children}
          </SkeletonTheme>
        </TooltipProvider>
      </NbPortalContainerContext.Provider>
      {createPortal(<div className="nb-shell" ref={setContainer} />, document.body)}
    </>
  );
}

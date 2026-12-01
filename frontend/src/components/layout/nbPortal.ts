import { createContext, useContext } from 'react';

export const NbPortalContainerContext = createContext<HTMLElement | null>(null);

export function useNbPortalContainer(): HTMLElement | undefined {
  return useContext(NbPortalContainerContext) ?? undefined;
}

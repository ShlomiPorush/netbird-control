// Modified by netbird-control on 2026-12-01. See NOTICE.md.
import React, { useContext } from "react";

export type ApplicationUser = {
  id?: string;
  name?: string;
  email?: string;
};

export type ApplicationContextValue = {
  toggleMobileNav: () => void;
  mobileNavOpen: boolean;
  user?: ApplicationUser;
  isNavigationCollapsed: boolean;
  toggleNavigation: () => void;
};

const ApplicationContext = React.createContext({} as ApplicationContextValue);

type Props = {
  value: ApplicationContextValue;
  children: React.ReactNode;
};

export default function ApplicationProvider({ value, children }: Props) {
  return (
    <ApplicationContext.Provider value={value}>
      {children}
    </ApplicationContext.Provider>
  );
}

export function useApplicationContext() {
  return useContext(ApplicationContext);
}

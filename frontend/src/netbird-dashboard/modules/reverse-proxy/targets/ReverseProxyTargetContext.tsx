// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import { createContext, useContext } from "react";
import type { ProxyService } from "@/lib/types";

const ReverseProxyTargetContext = createContext<ProxyService | null>(null);

export const ReverseProxyTargetProvider = ReverseProxyTargetContext.Provider;

export type ReverseProxyTargetDetail = NonNullable<
  ProxyService["targetsDetail"]
>[number];

export const useReverseProxyTarget = () => {
  const context = useContext(ReverseProxyTargetContext);
  if (!context) {
    throw new Error(
      "useReverseProxyTarget must be used within a ReverseProxyTargetProvider",
    );
  }
  return context;
};

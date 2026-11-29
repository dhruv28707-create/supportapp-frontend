import React, { createContext, useContext, useMemo } from "react";
import { usePlan, PlanInfo, DEFAULT_PLAN } from "../hooks/usePlan";

interface TokenContextType extends PlanInfo {
  loading: boolean;
  /** Last usage/plan read failed transiently; the state shown is last-known. */
  refreshFailed: boolean;
  refreshPlan: () => Promise<PlanInfo>;
  refreshDeveloperAccess: () => Promise<PlanInfo>;
}

const TokenContext = createContext<TokenContextType>({
  ...DEFAULT_PLAN,
  loading: true,
  refreshFailed: false,
  refreshPlan: async () => DEFAULT_PLAN,
  refreshDeveloperAccess: async () => DEFAULT_PLAN,
});

export const TokenProvider = ({ children }: { children: React.ReactNode }) => {
  // usePlan returns every PlanInfo field plus loading/refresh helpers, so the
  // whole object is the context value (new plan fields flow through without
  // having to be listed here).
  const {
    loading,
    refreshFailed,
    refreshPlan,
    refreshDeveloperAccess,
    ...planInfo
  } = usePlan();

  const value = useMemo<TokenContextType>(
    () => ({ ...planInfo, loading, refreshFailed, refreshPlan, refreshDeveloperAccess }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(planInfo), loading, refreshFailed, refreshPlan, refreshDeveloperAccess]
  );

  return (
    <TokenContext.Provider value={value}>
      {children}
    </TokenContext.Provider>
  );
};

export const useToken = () => useContext(TokenContext);
import type { QueryClient } from "@tanstack/react-query";
import { createContext, type ReactNode, useContext } from "react";
import { queryKeys } from "./keys";

export interface AccountScope {
  readonly accountScope: string;
  /** Guard asynchronous mutation callbacks before cache writes or notifications. */
  isCurrent(): boolean;
}

const Context = createContext<AccountScope | null>(null);

export function AccountScopeProvider({
  value,
  children,
}: {
  value: AccountScope;
  children: ReactNode;
}) {
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useAccountScope(): AccountScope {
  const scope = useContext(Context);
  if (!scope) throw new Error("Account scope is unavailable");
  return scope;
}

export function isCurrentAccountScope(
  client: QueryClient,
  activeScope: string | null,
  expected: string,
): boolean {
  const identity = client.getQueryData<{ accountScope: string }>(
    queryKeys.identity(),
  );
  const state = client.getQueryState(queryKeys.identity());
  return (
    activeScope === expected &&
    identity?.accountScope === expected &&
    state?.status === "success" &&
    state.fetchStatus === "idle"
  );
}

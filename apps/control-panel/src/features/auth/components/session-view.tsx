import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { LogoLoader } from "@/components/logo-loader";
import { ShellPage } from "@/components/shell/page";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ApiFailure } from "@/lib/api/client";
import { reportUnexpectedError } from "@/lib/errors/report";
import { discardPrivateState } from "@/lib/query/isolation";
import { queryKeys } from "@/lib/query/keys";
import { AccountScopeProvider, isCurrentAccountScope } from "@/lib/query/scope";
import { SessionRequired } from "../api";
import { identityQuery } from "../queries";
import { CredentialsForm } from "./credentials-form";

export function SessionView({ children }: { children?: ReactNode }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const identity = useQuery(identityQuery);
  const [activeScope, setActiveScope] = useState<string | null>(null);
  const activeScopeRef = useRef<string | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel("vibeeasy-dashboard-auth");
    channelRef.current = channel;
    channel.onmessage = () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.identity() });
    };
    return () => {
      channelRef.current = null;
      channel.close();
    };
  }, [queryClient]);

  useLayoutEffect(() => {
    const next = identity.isSuccess ? identity.data.accountScope : null;
    if (!identity.isSuccess && !(identity.error instanceof SessionRequired))
      return;
    if (next === activeScopeRef.current) return;
    activeScopeRef.current = next;
    let live = true;
    // Suspend private rendering before cancelling and discarding old work.
    setActiveScope(null);
    void (async () => {
      await discardPrivateState(queryClient, () => live);
      if (!live) return;
      await router.invalidate().catch(() => undefined);
      if (live) setActiveScope(next);
      channelRef.current?.postMessage("changed");
    })().catch((error: unknown) => {
      reportUnexpectedError(error, { boundary: "route" });
    });
    return () => {
      live = false;
    };
  }, [
    identity.isSuccess,
    identity.data?.accountScope,
    identity.error,
    queryClient,
    router,
  ]);

  if (
    identity.isPending ||
    (identity.isSuccess && activeScope !== identity.data.accountScope)
  )
    return (
      <main id="main" className="grid min-h-dvh place-items-center">
        <LogoLoader label="Checking your session" />
      </main>
    );
  if (identity.isSuccess)
    return (
      <AccountScopeProvider
        key={identity.data.accountScope}
        value={{
          accountScope: identity.data.accountScope,
          isCurrent: () =>
            isCurrentAccountScope(
              queryClient,
              activeScopeRef.current,
              identity.data.accountScope,
            ),
        }}
      >
        {children}
      </AccountScopeProvider>
    );
  if (identity.error instanceof SessionRequired) return <CredentialsForm />;
  if (
    identity.error instanceof ApiFailure &&
    identity.error.problem.status === 403
  )
    return (
      <ShellPage>
        <h1 className="text-2xl font-semibold">Access unavailable</h1>
        <Alert variant="destructive" role="alert">
          <AlertDescription>
            Your account needs additional permission to open the control panel.
          </AlertDescription>
        </Alert>
      </ShellPage>
    );
  return (
    <ShellPage>
      <h1 className="text-2xl font-semibold">Connection unavailable</h1>
      <Alert variant="destructive" role="alert">
        <AlertDescription>
          Your session could not be checked. Try again.
        </AlertDescription>
      </Alert>
      <Button type="button" onClick={() => void identity.refetch()}>
        Try again
      </Button>
    </ShellPage>
  );
}

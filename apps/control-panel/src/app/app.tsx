import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { ThemeProvider } from "next-themes";
import { useState } from "react";
import { ErrorBoundary } from "react-error-boundary";
import { RecoveryContent } from "@/components/recovery-content";
import { Button } from "@/components/ui/button";
import { SessionRequired } from "@/features/auth/api";
import { ApiFailure, HttpFailure, NetworkFailure } from "@/lib/api/client";
import { browserConfig } from "@/lib/env";
import { reportUnexpectedError } from "@/lib/errors/report";
import { queryKeys } from "@/lib/query/keys";
import { routeTree } from "@/routeTree.gen";

function makeRouter() {
  return createRouter({ routeTree });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof makeRouter>;
  }
}

export function createDashboardQueryClient() {
  const mutationScopes = new WeakMap<object, string | undefined>();
  const client = new QueryClient({
    queryCache: new QueryCache({
      onError(error, query) {
        if (
          client.getQueryCache().get(query.queryHash) !== query ||
          error instanceof SessionRequired
        )
          return;
        if (query.queryKey[0] === "private") {
          const identity = client.getQueryData<{ accountScope: string }>(
            queryKeys.identity(),
          );
          if (
            identity?.accountScope !== query.queryKey[1] ||
            client.getQueryState(queryKeys.identity())?.fetchStatus !== "idle"
          )
            return;
        }
        reportUnexpectedError(error, { boundary: "query" });
      },
    }),
    mutationCache: new MutationCache({
      onMutate(_variables, mutation) {
        mutationScopes.set(
          mutation,
          client.getQueryData<{ accountScope: string }>(queryKeys.identity())
            ?.accountScope,
        );
      },
      onError(error, _variables, _context, mutation) {
        const startedScope = mutationScopes.get(mutation);
        if (
          startedScope &&
          (client.getQueryData<{ accountScope: string }>(queryKeys.identity())
            ?.accountScope !== startedScope ||
            client.getQueryState(queryKeys.identity())?.fetchStatus !== "idle")
        )
          return;
        if (
          client
            .getMutationCache()
            .getAll()
            .some((candidate) => candidate === mutation)
        )
          reportUnexpectedError(error, { boundary: "mutation" });
      },
    }),
    defaultOptions: {
      queries: {
        gcTime: browserConfig.inactiveRetentionMs,
        staleTime: browserConfig.productStaleMs,
        retry: (failures, error) =>
          failures < browserConfig.transientRetryCount &&
          (error instanceof NetworkFailure ||
            (error instanceof ApiFailure &&
              (error.problem.retry === "safe" ||
                error.problem.retry === "backoff")) ||
            (error instanceof HttpFailure && error.status >= 500)),
      },
      mutations: { retry: false },
    },
  });
  return client;
}

export function App() {
  const [queryClient] = useState(createDashboardQueryClient);
  const [router] = useState(makeRouter);
  return (
    <ErrorBoundary
      onError={(error) => {
        try {
          reportUnexpectedError(error, { boundary: "app" });
        } catch {
          // Reporting must not replace the original render failure.
        }
      }}
      fallbackRender={({ resetErrorBoundary }) => (
        <main id="main" className="mx-auto max-w-lg space-y-4 p-6">
          <RecoveryContent
            heading="The control panel could not render"
            description="Try again, or reload the page if the application was updated."
            actions={
              <>
                <Button
                  className="min-h-11"
                  type="button"
                  onClick={resetErrorBoundary}
                >
                  Try again
                </Button>
                <a
                  href="/"
                  className="inline-flex min-h-11 items-center underline underline-offset-4"
                >
                  Reload control panel
                </a>
              </>
            }
          />
        </main>
      )}
    >
      <ThemeProvider
        attribute="class"
        defaultTheme="system"
        storageKey="vibeeasy-appearance"
        enableColorScheme={false}
        // CSR effects apply the theme. Keep the SSR bootstrap inert under self-only CSP.
        scriptProps={{ type: "application/json" }}
      >
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

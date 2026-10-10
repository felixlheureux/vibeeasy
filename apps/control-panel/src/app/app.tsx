import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { ThemeProvider } from "next-themes";
import { useState } from "react";
import { ErrorBoundary } from "react-error-boundary";
import { RecoveryContent } from "@/components/recovery-content";
import { Button } from "@/components/ui/button";
import { ApiFailure, HttpFailure, NetworkFailure } from "@/lib/api/client";
import { browserConfig } from "@/lib/env";
import { reportUnexpectedError } from "@/lib/errors/report";
import { routeTree } from "@/routeTree.gen";

function makeRouter() {
  return createRouter({ routeTree });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof makeRouter>;
  }
}

export function App() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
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
      }),
  );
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

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { ThemeProvider } from "next-themes";
import { useState } from "react";
import { ErrorBoundary } from "react-error-boundary";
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
      onError={(error) => reportUnexpectedError(error, { boundary: "app" })}
      fallbackRender={({ resetErrorBoundary }) => (
        <main className="mx-auto max-w-lg space-y-4 p-6">
          <h1 className="text-2xl font-semibold">
            The control panel could not render
          </h1>
          <p>Try again, or reload the page if the application was updated.</p>
          <Button type="button" onClick={resetErrorBoundary}>
            Try again
          </Button>
          <a href="/" className="inline-flex items-center px-3 underline">
            Reload control panel
          </a>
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

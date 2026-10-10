import { useQueryClient } from "@tanstack/react-query";
import {
  createRootRoute,
  type ErrorComponentProps,
  Link,
  Outlet,
  useRouter,
} from "@tanstack/react-router";
import { useEffect } from "react";
import { RecoveryContent } from "@/components/recovery-content";
import { ShellPage } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { reportUnexpectedError } from "@/lib/errors/report";

function RouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  useEffect(() => {
    try {
      reportUnexpectedError(error, { boundary: "route" });
    } catch {
      // Reporting must not replace the original route failure.
    }
  }, [error]);
  return (
    <ShellPage>
      <RecoveryContent
        heading="This page could not load"
        description="You can retry or return to the control panel."
        actions={
          <>
            <Button
              className="min-h-11"
              type="button"
              onClick={() => {
                reset();
                void queryClient.resetQueries();
                void router.invalidate();
              }}
            >
              Try again
            </Button>
            <Link
              to="/"
              className="inline-flex min-h-11 items-center underline underline-offset-4"
            >
              Control panel
            </Link>
          </>
        }
      />
    </ShellPage>
  );
}

export const Route = createRootRoute({
  component: () => <Outlet />,
  errorComponent: RouteError,
  notFoundComponent: () => (
    <ShellPage>
      <RecoveryContent
        heading="Page not found"
        description="Check the address or return to the control panel."
        actions={
          <Link
            to="/"
            className="inline-flex min-h-11 items-center underline underline-offset-4"
          >
            Control panel
          </Link>
        }
      />
    </ShellPage>
  ),
});

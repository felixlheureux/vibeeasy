import { useQueryClient } from "@tanstack/react-query";
import {
  createRootRoute,
  type ErrorComponentProps,
  Link,
  Outlet,
  useRouter,
} from "@tanstack/react-router";
import { useEffect } from "react";
import { ShellPage } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { reportUnexpectedError } from "@/lib/errors/report";

function RouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  useEffect(() => reportUnexpectedError(error, { boundary: "route" }), [error]);
  return (
    <ShellPage>
      <h1 className="text-2xl font-semibold">This page could not load</h1>
      <p className="text-muted-foreground">
        You can retry or return to the control panel.
      </p>
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          onClick={() => {
            reset();
            void queryClient.resetQueries();
            void router.invalidate();
          }}
        >
          Try again
        </Button>
        <Link to="/" className="inline-flex items-center underline">
          Control panel
        </Link>
      </div>
    </ShellPage>
  );
}

export const Route = createRootRoute({
  component: () => <Outlet />,
  errorComponent: RouteError,
  notFoundComponent: () => (
    <ShellPage>
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <Link to="/" className="inline-flex items-center underline">
        Control panel
      </Link>
    </ShellPage>
  ),
});

import {
  type ErrorComponentProps,
  Link,
  useRouter,
} from "@tanstack/react-router";
import { useEffect } from "react";
import { RecoveryContent } from "@/components/recovery-content";
import { Button } from "@/components/ui/button";
import { reportUnexpectedError } from "@/lib/errors/report";

export function DashboardPageError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  useEffect(() => {
    try {
      reportUnexpectedError(error, { boundary: "route" });
    } catch {
      // Reporting must not replace the original route failure.
    }
  }, [error]);
  return (
    <div className="max-w-2xl px-4 lg:px-6">
      <RecoveryContent
        level={2}
        heading="This page could not load"
        description="You can retry or use the navigation to open another page."
        actions={
          <>
            <Button
              className="min-h-11"
              type="button"
              onClick={() => {
                reset();
                void router.invalidate();
              }}
            >
              Try again
            </Button>
            <Link
              to="/"
              search={{}}
              className="inline-flex min-h-11 items-center underline underline-offset-4"
            >
              Control panel
            </Link>
          </>
        }
      />
    </div>
  );
}

import {
  type ErrorComponentProps,
  Link,
  useRouter,
} from "@tanstack/react-router";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { reportUnexpectedError } from "@/lib/errors/report";

export function DashboardPageError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  useEffect(() => reportUnexpectedError(error, { boundary: "route" }), [error]);
  return (
    <div className="space-y-4 px-4 lg:px-6">
      <h2 className="text-xl font-semibold">This page could not load</h2>
      <p>You can retry or use the navigation to open another page.</p>
      <Link to="/" search={{}} className="inline-block underline">
        Control panel
      </Link>
      <Button
        type="button"
        onClick={() => {
          reset();
          void router.invalidate();
        }}
      >
        Try again
      </Button>
    </div>
  );
}

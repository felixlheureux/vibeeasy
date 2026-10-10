import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ApiFailure, HttpFailure } from "@/lib/api/client";
import { queryKeys } from "@/lib/query/keys";

export function ReadError({
  error,
  retry,
  resource = "Projects",
  retryLabel = "Try again",
}: {
  error: unknown;
  retry?: (() => void) | undefined;
  resource?:
    | "Projects"
    | "Starters"
    | "Working app status"
    | "Working app"
    | "Live app"
    | "App accounts"
    | "Production"
    | "Deployment history"
    | "Deployment";
  retryLabel?: string;
}) {
  const client = useQueryClient();
  const status =
    error instanceof ApiFailure
      ? error.problem.status
      : error instanceof HttpFailure
        ? error.status
        : undefined;
  useEffect(() => {
    if (status === 401)
      void client.invalidateQueries({ queryKey: queryKeys.identity() });
  }, [status, client]);
  return (
    <div className="space-y-3">
      <Alert variant="destructive" role="alert">
        <AlertDescription>
          {status === 401
            ? "Your session expired. Sign in again."
            : status === 403 || status === 404
              ? "This Project is unavailable or you do not have access."
              : `${resource} could not be loaded. Try again.`}
        </AlertDescription>
      </Alert>
      {retry && (
        <Button
          variant="outline"
          className="h-auto min-h-11 whitespace-normal text-left"
          type="button"
          onClick={retry}
        >
          {retryLabel}
        </Button>
      )}
    </div>
  );
}

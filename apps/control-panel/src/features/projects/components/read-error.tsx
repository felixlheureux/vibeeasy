import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  ApiFailure,
  ContractFailure,
  HttpFailure,
  MutationOutcomeUnknown,
} from "@/lib/api/client";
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
    | "Workspace"
    | "Projects"
    | "Starters"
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
  const problem = error instanceof ApiFailure ? error.problem : undefined;
  const inspectFirst =
    error instanceof MutationOutcomeUnknown ||
    problem?.retry === "inspect_first";
  const reference =
    problem?.error_id ??
    problem?.request_id ??
    (error instanceof ContractFailure ? error.context.request_id : undefined);
  const safeReference =
    reference && /^[a-zA-Z0-9_.:-]{1,128}$/.test(reference)
      ? reference
      : undefined;
  useEffect(() => {
    if (status === 401)
      void client.invalidateQueries({ queryKey: queryKeys.identity() });
  }, [status, client]);
  return (
    <div className="min-w-0 space-y-3 [overflow-wrap:anywhere]">
      <Alert variant="destructive" role="alert">
        <AlertDescription>
          {status === 401
            ? "Your session expired. Sign in again."
            : status === 403 || status === 404
              ? "This Project is unavailable or you do not have access."
              : inspectFirst
                ? "The operation outcome could not be confirmed."
                : `${resource} could not be loaded. Try again.`}
        </AlertDescription>
      </Alert>
      {status !== 401 && status !== 403 && status !== 404 && problem && (
        <p className="text-sm text-muted-foreground">
          {problem.explanation?.causes[0]?.message ??
            problem.detail.slice(0, 512)}
        </p>
      )}
      {error instanceof ContractFailure && (
        <p className="text-sm text-muted-foreground">
          The server response could not be verified.
        </p>
      )}
      {inspectFirst && (
        <p className="text-sm text-muted-foreground">
          Check current Project state before trying the operation again.
        </p>
      )}
      {safeReference && (
        <p className="text-sm text-muted-foreground">
          Support reference: <span>{safeReference}</span>
        </p>
      )}
      {retry && !inspectFirst && problem?.retry !== "never" && (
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

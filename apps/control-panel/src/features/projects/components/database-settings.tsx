import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { panelVariants, SectionHeader } from "@/components/shell/content";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  ApiFailure,
  HttpFailure,
  MutationOutcomeUnknown,
} from "@/lib/api/client";
import { queryKeys } from "@/lib/query/keys";
import { useAccountScope } from "@/lib/query/scope";
import { enableProjectDatabase } from "../api";
import { projectQuery } from "../queries";

export function ProjectDatabaseSettings({ projectId }: { projectId: string }) {
  const scope = useAccountScope();
  const client = useQueryClient();
  const options = projectQuery(scope.accountScope, projectId);
  const project = useQuery(options);
  const controller = useRef<AbortController | null>(null);
  const outcome = useRef<HTMLParagraphElement>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [inspectOnly, setInspectOnly] = useState(false);
  useEffect(() => () => controller.current?.abort(), []);

  const action = useMutation({
    retry: false,
    mutationFn: async () => {
      // Synchronous admission also blocks clicks before React renders pending.
      if (
        controller.current ||
        !project.data ||
        project.data.archived_at ||
        (!inspectOnly && (project.isError || project.data.database_enabled))
      )
        return;
      const request = new AbortController();
      controller.current = request;
      const current = () => !request.signal.aborted && scope.isCurrent();
      setFeedback(null);
      let needsInspection = inspectOnly;
      try {
        await client.cancelQueries({
          queryKey: queryKeys.project(scope.accountScope, projectId),
          exact: true,
        });
        if (!current()) return;
        if (!needsInspection) {
          try {
            const result = await enableProjectDatabase(
              projectId,
              request.signal,
            );
            if (!current()) return;
            await client.cancelQueries({
              queryKey: queryKeys.project(scope.accountScope, projectId),
              exact: true,
            });
            if (!current()) return;
            client.setQueryData(options.queryKey, result);
          } catch (error) {
            if (
              !(error instanceof MutationOutcomeUnknown) &&
              !(
                error instanceof ApiFailure &&
                error.problem.retry === "inspect_first"
              )
            )
              throw error;
            needsInspection = true;
          }
        }
        if (!current()) return;
        if (needsInspection) {
          setInspectOnly(true);
          const inspected = await project.refetch({
            throwOnError: true,
          });
          if (!current()) return;
          setInspectOnly(false);
          if (!inspected.data?.database_enabled) {
            setFeedback(
              "Database is still off. You can try enabling it again.",
            );
            return;
          }
        }
        setFeedback("Database enabled.");
        outcome.current?.focus();
      } catch (error) {
        if (!current()) return;
        const status =
          error instanceof ApiFailure
            ? error.problem.status
            : error instanceof HttpFailure
              ? error.status
              : undefined;
        if (status === 401)
          void client.invalidateQueries({
            queryKey: queryKeys.identity(),
          });
        setFeedback(
          status === 401
            ? "Your session expired. Sign in again."
            : status === 403 || status === 404
              ? "This Project is unavailable or you do not have access."
              : needsInspection
                ? "Could not confirm database status. Check its status before trying again."
                : "Database could not be enabled. Try again.",
        );
      } finally {
        controller.current = null;
      }
    },
  });
  const enabled = project.data?.database_enabled;
  const label = inspectOnly
    ? action.isPending
      ? "Checking…"
      : "Unconfirmed"
    : action.isPending
      ? "Enabling…"
      : project.isPending
        ? "Loading…"
        : !project.data
          ? "Unavailable"
          : project.isError
            ? `Last observed: ${enabled ? "On" : "Off"}`
            : enabled
              ? "On"
              : "Off";
  return (
    <section
      aria-labelledby="database-heading"
      className={panelVariants({
        className: "w-full max-w-2xl",
      })}
    >
      <SectionHeader
        heading={
          <h2 id="database-heading" className="text-lg font-semibold">
            Database
          </h2>
        }
        actions={
          <StatusBadge
            label={label}
            tone={label === "On" ? "success" : "neutral"}
          />
        }
      >
        <p className="text-sm text-muted-foreground">
          Save persistent data for accounts, form submissions, leaderboards or
          progress in your app.
        </p>
      </SectionHeader>
      <div className="space-y-4 border-t pt-5">
        <p className="text-sm font-medium">
          {inspectOnly
            ? "The enable outcome has not been confirmed. Check its status before trying again."
            : action.isPending
              ? "Enabling database capability. The result has not been confirmed."
              : project.isPending
                ? "Loading database capability…"
                : !project.data
                  ? "Database capability could not be observed."
                  : project.isError
                    ? "Showing the last observed capability. Refresh Project to confirm its current status."
                    : enabled
                      ? "Database capability is enabled for this Project."
                      : "Database capability is off for this Project."}
        </p>
        <dl id="database-support" className="space-y-4 text-sm">
          <div className="space-y-1">
            <dt className="font-medium">Permanent capability</dt>
            <dd className="text-muted-foreground">
              Enabling is permanent. Database capability cannot be turned off.
            </dd>
          </div>
          <div className="space-y-1">
            <dt className="font-medium">Application code</dt>
            <dd className="text-muted-foreground">
              Your assistant still needs to add database-backed code to the app.
            </dd>
          </div>
          <div className="space-y-1">
            <dt className="font-medium">Live storage</dt>
            <dd className="text-muted-foreground">
              Enabling does not create a Live database immediately. A Live
              database is created only when a released version actually uses it.
              Capability alone does not confirm Live storage exists.
            </dd>
          </div>
        </dl>
      </div>
      {(enabled === false || (project.data && inspectOnly)) && (
        <Button
          type="button"
          className="h-auto min-h-11 whitespace-normal"
          aria-describedby="database-support"
          disabled={
            action.isPending ||
            !project.data ||
            Boolean(project.data.archived_at) ||
            (project.isError && !inspectOnly)
          }
          onClick={() => action.mutate()}
        >
          {action.isPending
            ? inspectOnly
              ? "Checking database…"
              : "Enabling database…"
            : inspectOnly
              ? "Check database status"
              : "Enable database"}
        </Button>
      )}
      {project.data?.archived_at && (
        <p className="text-sm text-muted-foreground">
          {enabled
            ? "This Project is archived. Database capability remains enabled; archived Projects are read-only."
            : "Archived Projects cannot enable a database."}
        </p>
      )}
      <p
        ref={outcome}
        tabIndex={-1}
        role="status"
        className="text-sm outline-none"
      >
        {enabled && feedback === "Database enabled."
          ? feedback
          : action.isPending
            ? inspectOnly
              ? "Checking database status…"
              : "Enabling database capability…"
            : null}
      </p>
      {feedback && feedback !== "Database enabled." && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{feedback}</AlertDescription>
        </Alert>
      )}
    </section>
  );
}

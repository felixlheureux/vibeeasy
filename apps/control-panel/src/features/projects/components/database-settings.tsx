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
      if (controller.current) return;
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
  const enabled = project.data?.database_enabled === true;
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
            label={enabled ? "On" : "Off"}
            tone={enabled ? "success" : "neutral"}
          />
        }
      />
      {enabled ? (
        <p className="text-sm text-muted-foreground">
          Your app can use persistent data. A Live database is created only when
          a released version actually uses it.
        </p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            Your app has no persistent VibeEasy database. Enable one when it
            needs shared data such as accounts, form submissions, leaderboards
            or saved progress.
          </p>
          <p id="database-support" className="text-sm text-muted-foreground">
            Enabling is permanent. It does not create a Live database
            immediately. Your assistant still needs to add database-backed code
            to the app.
          </p>
          <Button
            variant="secondary"
            type="button"
            aria-describedby="database-support"
            disabled={
              action.isPending ||
              !project.data ||
              Boolean(project.data.archived_at)
            }
            onClick={() => action.mutate()}
          >
            {action.isPending
              ? "Checking database…"
              : inspectOnly
                ? "Check database status"
                : "Enable database"}
          </Button>
          {project.data?.archived_at && (
            <p className="text-sm text-muted-foreground">
              Archived Projects cannot enable a database.
            </p>
          )}
        </>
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
            ? "Checking database status…"
            : null}
      </p>
      {feedback && feedback !== "Database enabled." && !enabled && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{feedback}</AlertDescription>
        </Alert>
      )}
    </section>
  );
}

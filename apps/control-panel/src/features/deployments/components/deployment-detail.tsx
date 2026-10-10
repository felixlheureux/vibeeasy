import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  type DeploymentResource,
  deploymentStepKeys,
} from "@vibeeasy/contracts";
import {
  CircleCheck,
  CircleDashed,
  CircleDot,
  CircleHelp,
  CircleX,
  Minus,
} from "lucide-react";
import { panelVariants, SectionHeader } from "@/components/shell/content";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { ReadError } from "@/features/projects/components/read-error";
import { useAccountScope } from "@/lib/query/scope";
import { deploymentQuery } from "../queries";
import { releaseStates, stepLabels, stepStates } from "../status";
import { DeploymentDate } from "./deployment-date";

const releaseOutcomes = {
  queued:
    "This release is waiting to start. Steps below show the last observed state.",
  running:
    "This release is in progress. Steps update as new results are confirmed.",
  succeeded: "This release completed successfully.",
  failed:
    "This release failed. Ask your assistant to inspect the release before attempting another.",
  superseded: "A newer release replaced this attempt as the desired release.",
  cancel_requested:
    "Cancellation was requested. Work may still be settling; cancellation does not undo changes already applied.",
  cancelled:
    "This release was cancelled. Cancellation does not undo changes already applied.",
  reconciling:
    "The outcome is still being confirmed. An unconfirmed result is not success; ask your assistant to inspect the release.",
} as const satisfies Record<DeploymentResource["status"], string>;

const stepIcons = {
  pending: CircleDashed,
  running: CircleDot,
  succeeded: CircleCheck,
  failed: CircleX,
  reconciling: CircleHelp,
  skipped: Minus,
} as const satisfies Record<
  DeploymentResource["steps"][number]["status"],
  typeof CircleDot
>;

export function DeploymentDetail({
  projectId,
  deploymentId,
}: {
  projectId: string;
  deploymentId: string;
}) {
  const scope = useAccountScope();
  const result = useQuery(
    deploymentQuery(scope.accountScope, projectId, deploymentId),
  );
  return (
    <section aria-label="Deployment detail" className={panelVariants()}>
      <Link
        to="/projects/$projectId/deployments"
        params={{ projectId }}
        className="text-sm underline underline-offset-4"
      >
        Back to deployment history
      </Link>
      <SectionHeader
        heading={<h2 className="text-lg font-semibold">Release detail</h2>}
        actions={
          <Button
            variant="outline"
            disabled={result.isFetching}
            onClick={() => void result.refetch()}
          >
            Refresh release
          </Button>
        }
      />
      {result.isPending && (
        <div role="status">
          <span className="sr-only">Loading deployment…</span>
          <Skeleton aria-hidden="true" className="h-40 w-full" />
        </div>
      )}
      {result.isError && (
        <div className="space-y-2">
          {result.data && (
            <p className="text-sm text-muted-foreground">
              Release inspection failed. Showing the last observed result and
              steps; they may be out of date.
            </p>
          )}
          <ReadError
            resource="Deployment"
            error={result.error}
            retry={() => void result.refetch()}
          />
        </div>
      )}
      {result.data && (
        <>
          <div className="space-y-3 border-b pb-5">
            <div
              aria-live="polite"
              aria-atomic="true"
              className="flex flex-wrap gap-2"
            >
              <StatusBadge {...releaseStates[result.data.status]} />
              {result.data.current && (
                <StatusBadge tone="success" label="Live" />
              )}
              {result.data.desired && (
                <StatusBadge tone="information" label="Desired release" />
              )}
            </div>
            <p className="max-w-prose text-sm text-muted-foreground">
              {releaseOutcomes[result.data.status]}
            </p>
            <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <div className="min-w-0 sm:col-span-2 lg:col-span-3">
                <dt className="text-muted-foreground">Release ID</dt>
                <dd className="mt-1 font-medium [overflow-wrap:anywhere]">
                  {result.data.id}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Created</dt>
                <dd className="mt-1">
                  <DeploymentDate value={result.data.created_at} />
                </dd>
              </div>
              {result.data.started_at && (
                <div>
                  <dt className="text-muted-foreground">Started</dt>
                  <dd className="mt-1">
                    <DeploymentDate value={result.data.started_at} />
                  </dd>
                </div>
              )}
              {result.data.finished_at && (
                <div>
                  <dt className="text-muted-foreground">Finished</dt>
                  <dd className="mt-1">
                    <DeploymentDate value={result.data.finished_at} />
                  </dd>
                </div>
              )}
              {result.data.cancel_requested_at && (
                <div>
                  <dt className="text-muted-foreground">
                    Cancellation requested
                  </dt>
                  <dd className="mt-1">
                    <DeploymentDate value={result.data.cancel_requested_at} />
                  </dd>
                </div>
              )}
            </dl>
          </div>
          <ol aria-label="Deployment steps" className="max-w-3xl">
            {deploymentStepKeys.map((key) => {
              const step = result.data.steps.find(
                (candidate) => candidate.key === key,
              );
              if (!step) return null; // Complete unique keys were validated at the API boundary.
              const Icon = stepIcons[step.status];
              return (
                <li key={key} className="group relative pb-6 pl-10 last:pb-0">
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-3 top-6 border-l border-border group-last:hidden"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-0 flex size-6 items-center justify-center rounded-full border bg-card text-foreground"
                  >
                    <Icon className="size-4" />
                  </span>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <h3 className="text-sm font-medium">{stepLabels[key]}</h3>
                    <StatusBadge {...stepStates[step.status]} />
                  </div>
                  {(step.started_at || step.finished_at) && (
                    <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
                      {step.started_at && (
                        <div>
                          <dt>Started</dt>
                          <dd>
                            <DeploymentDate value={step.started_at} />
                          </dd>
                        </div>
                      )}
                      {step.finished_at && (
                        <div>
                          <dt>Finished</dt>
                          <dd>
                            <DeploymentDate value={step.finished_at} />
                          </dd>
                        </div>
                      )}
                    </dl>
                  )}
                  {step.error && (
                    <p className="mt-2 max-w-prose text-sm text-muted-foreground">
                      This step needs attention. Ask your assistant to inspect
                      the release.
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
        </>
      )}
      {result.isFetching && !result.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Refreshing deployment…
        </p>
      )}
    </section>
  );
}

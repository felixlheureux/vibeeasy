import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { deploymentStepKeys } from "@vibeeasy/contracts";
import { panelVariants, SectionHeader } from "@/components/shell/content";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { ReadError } from "@/features/projects/components/read-error";
import { useAccountScope } from "@/lib/query/scope";
import { deploymentQuery } from "../queries";
import { releaseStates, stepLabels, stepStates } from "../status";
import { DeploymentDate } from "./deployment-date";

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
        heading={<h2 className="text-lg font-semibold">Deployment detail</h2>}
        actions={
          <Button
            variant="outline"
            disabled={result.isFetching}
            onClick={() => void result.refetch()}
          >
            Refresh deployment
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
        <ReadError
          resource="Deployment"
          error={result.error}
          retry={() => void result.refetch()}
        />
      )}
      {result.data && (
        <>
          <div className="space-y-3 border-b pb-5">
            <p className="break-all text-sm font-medium">{result.data.id}</p>
            <div className="flex flex-wrap gap-2">
              <StatusBadge {...releaseStates[result.data.status]} />
              {result.data.current && (
                <StatusBadge tone="success" label="Current production" />
              )}
              {result.data.desired && (
                <StatusBadge tone="information" label="Desired release" />
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              Created <DeploymentDate value={result.data.created_at} />
            </p>
          </div>
          <ol aria-label="Deployment steps" className="divide-y">
            {deploymentStepKeys.map((key) => {
              const step = result.data.steps.find(
                (candidate) => candidate.key === key,
              );
              if (!step) return null; // Complete unique keys were validated at the API boundary.
              return (
                <li key={key} className="space-y-2 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-sm font-medium">{stepLabels[key]}</h3>
                    <StatusBadge {...stepStates[step.status]} />
                  </div>
                  {step.started_at && (
                    <p className="text-sm text-muted-foreground">
                      Started <DeploymentDate value={step.started_at} />
                    </p>
                  )}
                  {step.finished_at && (
                    <p className="text-sm text-muted-foreground">
                      Finished <DeploymentDate value={step.finished_at} />
                    </p>
                  )}
                  {step.error && (
                    <p className="text-sm text-muted-foreground">
                      This step failed. Ask your assistant to inspect the
                      release.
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

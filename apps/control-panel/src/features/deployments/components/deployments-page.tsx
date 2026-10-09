import { useInfiniteQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { panelVariants, SectionHeader } from "@/components/shell/content";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ReadError } from "@/features/projects/components/read-error";
import { useAccountScope } from "@/lib/query/scope";
import { deploymentsQuery } from "../queries";
import { releaseStates } from "../status";
import { DeploymentDate } from "./deployment-date";
import { ProductionSummary } from "./production-summary";
import { ReleaseLink } from "./release-link";

export function DeploymentsPage({ projectId }: { projectId: string }) {
  const scope = useAccountScope();
  const result = useInfiniteQuery(
    deploymentsQuery(scope.accountScope, projectId),
  );
  const deployments = useMemo(
    () => [
      ...new Map(
        (result.data?.pages ?? [])
          .flatMap((page) => page.deployments)
          .map((deployment) => [deployment.id, deployment] as const),
      ).values(),
    ],
    [result.data?.pages],
  );
  return (
    <div className="space-y-6">
      <ProductionSummary projectId={projectId} />
      <section aria-label="Deployment history" className="space-y-4">
        <SectionHeader
          heading={
            <h2 className="text-lg font-semibold">Deployment history</h2>
          }
          actions={
            <Button
              variant="outline"
              disabled={result.isFetching}
              onClick={() => void result.refetch()}
            >
              Refresh history
            </Button>
          }
        />
        <p className="text-sm text-muted-foreground">
          Releases from saved work, newest first. Select a release to inspect
          its progress.
        </p>
        {result.isPending && (
          <div role="status">
            <span className="sr-only">Loading deployments…</span>
            <Skeleton aria-hidden="true" className="h-40 w-full" />
          </div>
        )}
        {deployments.length > 0 && (
          <div className="overflow-hidden rounded-lg border">
            <Table
              className="table-fixed"
              containerProps={{
                role: "region",
                "aria-label": "Deployment history table",
                tabIndex: 0,
                "aria-description":
                  "Scroll horizontally to see all deployment columns on smaller screens.",
              }}
            >
              <TableCaption className="sr-only">
                Deployments ordered newest first
              </TableCaption>
              <TableHeader className="bg-muted">
                <TableRow>
                  <TableHead scope="col" className="w-2/5 sm:w-1/2">
                    Deployment
                  </TableHead>
                  <TableHead scope="col">Status</TableHead>
                  <TableHead scope="col">Created</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {deployments.map((deployment) => (
                  <TableRow
                    key={deployment.id}
                    className="focus-within:bg-muted/50"
                  >
                    <TableCell className="whitespace-normal align-top py-3">
                      <ReleaseLink deployment={deployment} />
                      <div className="mt-2 flex flex-wrap gap-2">
                        {deployment.current && (
                          <StatusBadge tone="success" label="Current" />
                        )}
                        {deployment.desired && (
                          <StatusBadge tone="information" label="Desired" />
                        )}
                        {!deployment.current && !deployment.desired && (
                          <span className="text-muted-foreground">
                            Earlier release
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-normal align-top py-3">
                      <StatusBadge {...releaseStates[deployment.status]} />
                    </TableCell>
                    <TableCell className="whitespace-normal align-top py-3 text-muted-foreground">
                      <DeploymentDate value={deployment.created_at} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        {result.isError && (
          <ReadError
            resource="Deployment history"
            error={result.error}
            retry={
              result.isFetchNextPageError
                ? () => void result.fetchNextPage()
                : () => void result.refetch()
            }
            retryLabel={
              result.isFetchNextPageError
                ? "Try loading more deployments again"
                : "Try again"
            }
          />
        )}
        {result.isSuccess && deployments.length === 0 && (
          <div className={panelVariants({ treatment: "empty" })}>
            <h3 className="font-medium">No deployments yet</h3>
            <p className="text-sm text-muted-foreground">
              Ask your assistant to save and release your work when you are
              ready to publish.
            </p>
          </div>
        )}
        {deployments.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              {deployments.length}{" "}
              {deployments.length === 1 ? "deployment" : "deployments"} loaded
            </p>
            {result.hasNextPage && !result.isFetchNextPageError && (
              <Button
                variant="outline"
                disabled={result.isFetching}
                onClick={() => void result.fetchNextPage()}
              >
                Load more deployments
              </Button>
            )}
          </div>
        )}
        {result.isFetching && !result.isPending && (
          <p role="status" className="text-sm text-muted-foreground">
            {result.isFetchingNextPage
              ? "Loading more deployments…"
              : "Refreshing deployment history…"}
          </p>
        )}
      </section>
    </div>
  );
}

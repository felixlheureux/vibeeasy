import { useQuery } from "@tanstack/react-query";
import { RefreshCwIcon } from "lucide-react";
import { panelVariants, SectionHeader } from "@/components/shell/content";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { ReadError } from "@/features/projects/components/read-error";
import { useAccountScope } from "@/lib/query/scope";
import { productionQuery } from "../queries";
import { releaseStates } from "../status";
import { ReleaseLink } from "./release-link";

export function ProductionSummary({ projectId }: { projectId: string }) {
  const scope = useAccountScope();
  const result = useQuery(productionQuery(scope.accountScope, projectId));
  const attempts = [
    {
      label: "Desired release",
      heading: "Next attempt",
      deployment: result.data?.desired,
    },
    {
      label: "Latest release",
      heading: "Latest attempt",
      deployment: result.data?.latest,
    },
  ].filter(
    ({ deployment, label }) =>
      deployment &&
      deployment.id !== result.data?.current?.id &&
      (label !== "Latest release" ||
        deployment.id !== result.data?.desired?.id),
  );
  return (
    <section aria-label="Production" className={panelVariants()}>
      <SectionHeader
        heading={<h2 className="text-lg font-semibold">Live now</h2>}
        actions={
          <Button
            variant="ghost"
            disabled={result.isFetching}
            onClick={() => void result.refetch()}
          >
            <RefreshCwIcon aria-hidden="true" />
            Refresh production
          </Button>
        }
      />
      {result.isPending && (
        <div role="status">
          <span className="sr-only">Loading production…</span>
          <Skeleton aria-hidden="true" className="h-20 w-full" />
        </div>
      )}
      {result.isError && (
        <ReadError
          resource="Production"
          error={result.error}
          retry={() => void result.refetch()}
        />
      )}
      {result.data && (
        <div
          className={
            attempts.length
              ? "grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"
              : "space-y-5"
          }
        >
          <section
            className="min-w-0 space-y-3"
            aria-label="Current production"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">
                {result.data.current
                  ? "Confirmed release"
                  : "Not published yet"}
              </h3>
              {result.data.current && (
                <StatusBadge label="Live" tone="success" />
              )}
            </div>
            {result.data.current ? (
              <>
                <p className="text-sm">
                  <ReleaseLink deployment={result.data.current} />
                </p>
                {result.data.production_url && (
                  <div className="space-y-3">
                    <p className="break-all text-base font-medium">
                      {result.data.production_url}
                    </p>
                    <a
                      href={result.data.production_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={buttonVariants()}
                    >
                      Open production
                    </a>
                  </div>
                )}
                <p className="text-sm text-muted-foreground">
                  Confirmed production release. Changes may still be reaching
                  all locations.
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                No release yet. Ask your assistant to save and release your work
                when your app is ready to share.
              </p>
            )}
          </section>
          {attempts.length > 0 && (
            <div className="min-w-0 space-y-5 border-t pt-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
              {attempts.map(
                ({ label, heading, deployment }) =>
                  deployment && (
                    <section
                      key={label}
                      aria-label={heading}
                      className="min-w-0 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-medium">{heading}</h3>
                        <StatusBadge {...releaseStates[deployment.status]} />
                      </div>
                      <p className="text-sm">
                        <ReleaseLink deployment={deployment} />
                      </p>
                      {deployment.status === "failed" && (
                        <p className="text-sm text-muted-foreground">
                          This release failed.
                          {result.data.current
                            ? " The current production release is unchanged."
                            : " Production has not been activated."}
                        </p>
                      )}
                      {deployment.status === "reconciling" && (
                        <p className="text-sm text-muted-foreground">
                          The release outcome is being confirmed. Ask your
                          assistant to inspect it.
                        </p>
                      )}
                    </section>
                  ),
              )}
            </div>
          )}
        </div>
      )}
      {result.isError && result.data && (
        <p className="text-sm text-muted-foreground">
          Showing the last observed production state. Refresh to confirm what is
          live now.
        </p>
      )}
      {result.isFetching && !result.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Refreshing production…
        </p>
      )}
    </section>
  );
}

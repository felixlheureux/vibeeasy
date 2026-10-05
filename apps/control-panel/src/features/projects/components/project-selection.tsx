import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeftIcon, RefreshCwIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAccountScope } from "@/lib/query/scope";
import { projectQuery, workspaceQuery } from "../queries";
import { PreviewOpen } from "./preview-open";
import { ReadError } from "./read-error";

const developmentStates = {
  ready: {
    label: "Ready",
    copy: "Development workspace is ready. Open Preview to see your latest changes.",
  },
  cold: {
    label: "Asleep",
    copy: "Development workspace is asleep. Ask your assistant to start development before opening a preview.",
  },
  stopped: {
    label: "Stopped",
    copy: "Development workspace is stopped. Ask your assistant to start development before opening a preview.",
  },
  unknown: {
    label: "Unavailable",
    copy: "Development status is unavailable. Refresh or ask your assistant to inspect it.",
  },
} as const;

function Development({ projectId }: { projectId: string }) {
  const scope = useAccountScope();
  const result = useQuery(workspaceQuery(scope.accountScope, projectId));
  const status =
    developmentStates[
      result.isError ? "unknown" : (result.data?.workspace.status ?? "unknown")
    ];
  return (
    <section
      className="space-y-5 rounded-lg border p-4 sm:p-6"
      aria-label="Development"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Development</h2>
        {!result.isPending && <Badge variant="outline">{status.label}</Badge>}
      </div>
      {result.isPending ? (
        <div role="status" className="space-y-2">
          <span className="sr-only">Loading development status…</span>
          <div aria-hidden="true" className="space-y-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{status.copy}</p>
      )}
      {result.isError && (
        <ReadError
          resource="Development status"
          error={result.error}
          retry={() => void result.refetch()}
        />
      )}
      <PreviewOpen
        projectId={projectId}
        ready={!result.isError && result.data?.workspace.status === "ready"}
      >
        <Button
          variant="outline"
          type="button"
          disabled={result.isFetching}
          onClick={() => void result.refetch()}
        >
          <RefreshCwIcon aria-hidden="true" />
          Refresh development status
        </Button>
      </PreviewOpen>
      {result.isFetching && !result.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Refreshing development status…
        </p>
      )}
    </section>
  );
}

export function ProjectSelection({ projectId }: { projectId: string }) {
  const scope = useAccountScope();
  const result = useQuery(projectQuery(scope.accountScope, projectId));
  return (
    <div className="space-y-6">
      <Button variant="ghost" render={<Link to="/" search={{}} />}>
        <ArrowLeftIcon aria-hidden="true" />
        All Projects
      </Button>
      {result.isPending ? (
        <div role="status" className="space-y-6">
          <span className="sr-only">Loading Project…</span>
          <div aria-hidden="true" className="space-y-3">
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-40 w-full" />
          </div>
        </div>
      ) : result.isError ? (
        <ReadError error={result.error} retry={() => void result.refetch()} />
      ) : (
        <>
          <header className="space-y-4">
            <div className="flex flex-col items-start justify-between gap-3 sm:flex-row">
              <div className="min-w-0 w-full flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-3">
                  <h1 className="min-w-0 break-words text-2xl font-semibold">
                    {result.data.name}
                  </h1>
                  <Badge
                    variant={result.data.archived_at ? "secondary" : "outline"}
                  >
                    {result.data.archived_at ? "Archived" : "Active"}
                  </Badge>
                </div>
                <p className="break-words text-sm text-muted-foreground">
                  {result.data.slug}
                </p>
              </div>
              <Button
                variant="ghost"
                type="button"
                disabled={result.isFetching}
                onClick={() => void result.refetch()}
              >
                <RefreshCwIcon aria-hidden="true" />
                Refresh Project
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              Continue working with your connected AI assistant. Ask it to save
              a checkpoint for durable progress.
            </p>
            {result.isFetching && (
              <p role="status" className="text-sm text-muted-foreground">
                Refreshing Project…
              </p>
            )}
          </header>
          <Development
            key={`${scope.accountScope}:${projectId}`}
            projectId={projectId}
          />
          <section className="space-y-2 border-t pt-5" aria-label="Production">
            <h2 className="text-base font-semibold">Production</h2>
            <p className="text-sm text-muted-foreground">
              Production status is unavailable. Publishing is not available yet.
              A live preview does not confirm publication.
            </p>
          </section>
        </>
      )}
    </div>
  );
}

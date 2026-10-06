import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { RefreshCwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAccountScope } from "@/lib/query/scope";
import { workspaceQuery } from "../queries";
import { developmentStates } from "../status";
import { PreviewOpen } from "./preview-open";
import { ReadError } from "./read-error";

export function WorkingApp({
  projectId,
  fullSize = false,
}: {
  projectId: string;
  fullSize?: boolean;
}) {
  const scope = useAccountScope();
  const result = useQuery(workspaceQuery(scope.accountScope, projectId));
  const status =
    developmentStates[
      result.isError ? "unknown" : (result.data?.workspace.status ?? "unknown")
    ];
  return (
    <section className="min-w-0 space-y-5" aria-label="Working">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-lg font-semibold">Working</h3>
          <StatusBadge label="Private" tone="neutral" />
        </div>
        {!result.isPending && (
          <StatusBadge tone={status.tone} label={status.label} />
        )}
      </div>
      {result.isPending ? (
        <div role="status" className="space-y-2">
          <span className="sr-only">Loading working app status…</span>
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
          resource="Working app status"
          error={result.error}
          retry={() => void result.refetch()}
        />
      )}
      <p className="text-sm text-muted-foreground">
        Changes appear here while your assistant works.
      </p>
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
          Refresh working app status
        </Button>
        <Button
          variant="ghost"
          render={
            fullSize ? (
              <Link
                to="/projects/$projectId"
                params={{ projectId }}
                search={{ app: "working" }}
              />
            ) : (
              <Link to="/projects/$projectId/app" params={{ projectId }} />
            )
          }
        >
          {fullSize ? "Back to your app" : "Open full size"}
        </Button>
      </PreviewOpen>
      {result.isFetching && !result.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Refreshing working app status…
        </p>
      )}
    </section>
  );
}

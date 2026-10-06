import { useQuery } from "@tanstack/react-query";
import { RefreshCwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAccountScope } from "@/lib/query/scope";
import { workspaceQuery } from "../queries";
import { developmentStates } from "../status";
import { PreviewOpen } from "./preview-open";
import { ReadError } from "./read-error";

export function Development({ projectId }: { projectId: string }) {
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
        {!result.isPending && (
          <StatusBadge tone={status.tone} label={status.label} />
        )}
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

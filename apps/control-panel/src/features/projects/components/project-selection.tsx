import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { RefreshCwIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAccountScope } from "@/lib/query/scope";
import { projectQuery } from "../queries";
import { projectLifecycleStates } from "../status";
import { ReadError } from "./read-error";

export function ProjectSelection({
  projectId,
  children,
}: {
  projectId: string;
  children: ReactNode;
}) {
  const scope = useAccountScope();
  const result = useQuery(projectQuery(scope.accountScope, projectId));
  return (
    <div className="space-y-6">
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
                  <h1 className="min-w-0 [overflow-wrap:anywhere] text-2xl font-semibold">
                    {result.data.name}
                  </h1>
                  <StatusBadge
                    {...projectLifecycleStates[
                      result.data.archived_at ? "archived" : "active"
                    ]}
                  />
                </div>
                <p className="[overflow-wrap:anywhere] text-sm text-muted-foreground">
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
          <nav aria-label="Project sections" className="flex gap-2 border-b">
            <Button
              variant="ghost"
              className="h-11 rounded-none border-0 border-b-2 border-transparent aria-[current=page]:border-foreground aria-[current=page]:font-semibold"
              render={
                <Link
                  to="/projects/$projectId"
                  params={{ projectId }}
                  activeOptions={{ exact: true }}
                  activeProps={{
                    "aria-current": "page",
                  }}
                />
              }
            >
              Overview
            </Button>
            <Button
              variant="ghost"
              className="h-11 rounded-none border-0 border-b-2 border-transparent aria-[current=page]:border-foreground aria-[current=page]:font-semibold"
              render={
                <Link
                  to="/projects/$projectId/deployments"
                  params={{ projectId }}
                  activeProps={{
                    "aria-current": "page",
                  }}
                />
              }
            >
              Deployments
            </Button>
          </nav>
          {children}
        </>
      )}
    </div>
  );
}

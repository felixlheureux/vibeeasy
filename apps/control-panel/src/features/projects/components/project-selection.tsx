import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "@tanstack/react-router";
import type { ProjectResource } from "@vibeeasy/contracts";
import { RefreshCwIcon } from "lucide-react";
import { createContext, type ReactNode, useContext } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { useProjectHandoff } from "@/features/project-creation/handoff-scope";
import { ApiFailure, HttpFailure } from "@/lib/api/client";
import { useAccountScope } from "@/lib/query/scope";
import { projectQuery } from "../queries";
import { projectLifecycleStates } from "../status";
import { ReadError } from "./read-error";
import { SourceDownload } from "./source-download";

const SelectedProject = createContext<ProjectResource | null>(null);

export function useSelectedProject() {
  const project = useContext(SelectedProject);
  if (!project) throw new Error("Selected Project required");
  return project;
}

export function ProjectSelection({
  projectId,
  children,
}: {
  projectId: string;
  children: ReactNode;
}) {
  const scope = useAccountScope();
  const pathname = useLocation({ select: (location) => location.pathname });
  const handoff = useProjectHandoff().read(projectId);
  const result = useQuery(projectQuery(scope.accountScope, projectId));
  const errorStatus =
    result.error instanceof ApiFailure
      ? result.error.problem.status
      : result.error instanceof HttpFailure
        ? result.error.status
        : undefined;
  const unavailable =
    errorStatus === 401 || errorStatus === 403 || errorStatus === 404;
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
      ) : result.isError && (!result.data || unavailable) ? (
        <ReadError error={result.error} retry={() => void result.refetch()} />
      ) : (
        <>
          <header className="space-y-4">
            <div className="flex flex-col items-start justify-between gap-3 sm:flex-row">
              <div className="min-w-0 w-full flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-3">
                  <h1
                    data-creation-focus={handoff ? "" : undefined}
                    tabIndex={handoff ? -1 : undefined}
                    className="min-w-0 [overflow-wrap:anywhere] text-2xl font-semibold"
                  >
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
              <div className="flex w-full flex-wrap items-start gap-2 sm:w-auto">
                <Button
                  variant="ghost"
                  type="button"
                  disabled={result.isFetching}
                  onClick={() => void result.refetch()}
                >
                  <RefreshCwIcon aria-hidden="true" />
                  Refresh Project
                </Button>
                <SourceDownload
                  key={`${scope.accountScope}:${projectId}:${pathname}`}
                  project={result.data}
                />
              </div>
            </div>
            <p className="text-sm text-muted-foreground">
              Build with your agent. Working is private; Live is public.
            </p>
            {result.isFetching && (
              <p role="status" className="text-sm text-muted-foreground">
                Refreshing Project…
              </p>
            )}
          </header>
          <nav
            aria-label="Project sections"
            className="flex flex-wrap gap-2 border-b"
          >
            {(
              [
                ["/projects/$projectId", "Overview"],
                ["/projects/$projectId/deployments", "Deployments"],
                ["/projects/$projectId/settings", "Settings"],
              ] as const
            ).map(([to, label]) => (
              <Link
                key={to}
                to={to}
                params={{ projectId }}
                activeOptions={{
                  exact: to === "/projects/$projectId",
                  includeSearch: false,
                }}
                activeProps={{ "aria-current": "page" }}
                className={buttonVariants({
                  variant: "ghost",
                  className:
                    "h-11 rounded-none border-0 border-b-2 border-transparent aria-[current=page]:border-foreground aria-[current=page]:font-semibold",
                })}
              >
                {label}
              </Link>
            ))}
          </nav>
          {result.isRefetchError && (
            <ReadError
              error={result.error}
              retry={() => void result.refetch()}
            />
          )}
          <SelectedProject.Provider value={result.data}>
            {children}
          </SelectedProject.Provider>
        </>
      )}
    </div>
  );
}

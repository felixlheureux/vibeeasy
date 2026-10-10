import { useInfiniteQuery, useIsFetching } from "@tanstack/react-query";
import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";
import {
  contentVariants,
  panelVariants,
  SectionHeader,
} from "@/components/shell/content";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { queryKeys } from "@/lib/query/keys";
import { useAccountScope } from "@/lib/query/scope";
import { isEmptyAccount, projectsQuery } from "../queries";
import { ProjectsFooter } from "./projects-footer";
import { ProjectsTable } from "./projects-table";
import { ProjectsToolbar } from "./projects-toolbar";
import { ReadError } from "./read-error";

type ProjectsPageProps = {
  query: string;
  archived: boolean;
  onSearch: (value: string) => void;
  onArchivedChange: (value: boolean) => void;
};

export function ProjectsPage(props: ProjectsPageProps) {
  const scope = useAccountScope();
  const router = useRouter();
  // Identity can refetch to the same value; subscribe to completion without a read.
  const identityFetching = useIsFetching({ queryKey: queryKeys.identity() });
  const eligible = !props.query.trim() && props.archived;
  const routeIdle = useRouterState({
    select: (state) => state.status === "idle",
  });
  const result = useInfiniteQuery({
    ...projectsQuery(scope.accountScope, props.query, props.archived),
    // Empty cache is never navigation evidence: revalidate each eligible entry.
    ...(eligible ? { refetchOnMount: "always" as const } : {}),
  });
  const redirect =
    eligible &&
    result.isSuccess &&
    result.isFetchedAfterMount &&
    result.fetchStatus === "idle" &&
    isEmptyAccount(result.data);
  useEffect(() => {
    if (!redirect || !routeIdle || identityFetching || !scope.isCurrent())
      return;
    // A completed read must not redirect a pending destination or an old account.
    if (
      router.state.status !== "idle" ||
      router.state.location.pathname !== "/"
    )
      return;
    void router.navigate({ to: "/projects/new", replace: true });
  }, [redirect, routeIdle, identityFetching, scope, router]);
  const projects = useMemo(
    () => [
      ...new Map(
        (result.data?.pages ?? [])
          .flatMap((page) => page.data)
          .map((project) => [project.id, project] as const),
      ).values(),
    ],
    [result.data?.pages],
  );
  const empty = result.isSuccess && projects.length === 0;
  const awaitingAccount =
    eligible &&
    !result.isError &&
    projects.length === 0 &&
    (result.isPending ||
      result.isFetching ||
      !result.isFetchedAfterMount ||
      redirect);

  return (
    <section aria-label="Projects" className={contentVariants()}>
      <SectionHeader
        heading={<h2 className="text-2xl font-semibold">Your Projects</h2>}
        actions={
          <Link to="/projects/new" className={buttonVariants()}>
            New Project
          </Link>
        }
      >
        <p className="text-sm text-muted-foreground">
          Find your recent work and continue with your AI assistant.
        </p>
      </SectionHeader>
      <div className="min-w-0 overflow-hidden rounded-lg border bg-card text-card-foreground">
        {!awaitingAccount && (
          <ProjectsToolbar
            query={props.query}
            archived={props.archived}
            refreshing={result.isFetching}
            onSearch={props.onSearch}
            onArchivedChange={props.onArchivedChange}
            onRefresh={() => {
              void result.refetch();
            }}
          />
        )}
        <div role="status" aria-live="polite" className="sr-only">
          {result.isPending || awaitingAccount
            ? "Loading Projects…"
            : result.isFetching
              ? result.isFetchingNextPage
                ? "Loading more Projects…"
                : "Refreshing Projects…"
              : ""}
        </div>
        {(result.isPending || awaitingAccount) && (
          <div aria-hidden="true" className="overflow-hidden">
            <div className="border-b bg-muted/50 p-4">
              <Skeleton className="h-4 w-24" />
            </div>
            {["first", "second", "third"].map((row) => (
              <div
                key={row}
                className="flex items-center gap-6 border-b p-4 last:border-0"
              >
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-2/3 max-w-60" />
                  <Skeleton className="h-3 w-1/3 max-w-32" />
                </div>
                <Skeleton className="h-5 w-16" />
                <Skeleton className="hidden h-4 w-32 sm:block" />
              </div>
            ))}
          </div>
        )}
        {projects.length > 0 && <ProjectsTable projects={projects} />}
        {result.isError && (
          <div className="border-t p-4 sm:px-6">
            <ReadError
              error={result.error}
              retry={
                result.isFetchNextPageError
                  ? undefined
                  : () => {
                      void result.refetch();
                    }
              }
            />
          </div>
        )}

        {empty && props.query.trim() && (
          <div
            className={panelVariants({
              treatment: "empty",
              className: "rounded-none border-0 border-t border-solid",
            })}
          >
            <h2 className="break-words text-base font-semibold">
              No Projects match “{props.query}”
            </h2>
            <p className="text-sm text-muted-foreground">
              Try a different name or clear your search.
            </p>
            <Button
              variant="outline"
              type="button"
              className="min-h-11"
              onClick={() => props.onSearch("")}
            >
              Clear Project search
            </Button>
          </div>
        )}
        {empty && !props.query.trim() && !props.archived && (
          <div
            className={panelVariants({
              treatment: "empty",
              className: "rounded-none border-0 border-t border-solid",
            })}
          >
            <h2 className="text-base font-semibold">No active Projects</h2>
            <p className="text-sm text-muted-foreground">
              Archived Projects may still be available.
            </p>
            <Button
              variant="outline"
              type="button"
              className="min-h-11"
              onClick={() => props.onArchivedChange(true)}
            >
              Include archived Projects
            </Button>
          </div>
        )}
        {projects.length > 0 && (
          <ProjectsFooter
            loadedCount={projects.length}
            hasMore={result.hasNextPage}
            fetching={result.isFetching}
            nextPageFailed={result.isFetchNextPageError}
            onLoadMore={() => {
              void result.fetchNextPage();
            }}
          />
        )}
      </div>
    </section>
  );
}

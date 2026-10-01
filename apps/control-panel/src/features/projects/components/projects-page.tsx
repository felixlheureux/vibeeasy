import { useInfiniteQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { GettingStarted } from "@/features/getting-started/getting-started";
import { useAccountScope } from "@/lib/query/scope";
import { projectsQuery } from "../queries";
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
  const result = useInfiniteQuery(
    projectsQuery(scope.accountScope, props.query, props.archived),
  );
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
  const accountEmpty = empty && !props.query.trim() && props.archived;

  return (
    <section
      aria-label="Projects"
      className="flex min-w-0 flex-col gap-4 px-4 lg:px-6"
    >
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
      <div
        role="status"
        aria-live="polite"
        className="text-sm text-muted-foreground"
      >
        {result.isPending
          ? "Loading Projects…"
          : result.isFetching
            ? result.isFetchingNextPage
              ? "Loading more Projects…"
              : "Refreshing Projects…"
            : ""}
      </div>
      {projects.length > 0 && <ProjectsTable projects={projects} />}
      {result.isError && (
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
      )}
      {accountEmpty && <GettingStarted welcome />}
      {empty && props.query.trim() && (
        <p>
          No Projects match this search. Clear the search to see other Projects.
        </p>
      )}
      {empty && !props.query.trim() && !props.archived && (
        <div className="flex flex-wrap items-center gap-3">
          <p>No active Projects. Earlier work may be archived.</p>
          <Button
            variant="outline"
            size="sm"
            type="button"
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
    </section>
  );
}

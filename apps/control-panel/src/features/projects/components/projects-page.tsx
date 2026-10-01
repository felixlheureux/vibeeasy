import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { format, isValid } from "date-fns";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useAccountScope } from "@/lib/query/scope";
import { projectsQuery } from "../queries";
import { ReadError } from "./read-error";

export function ProjectsPage({
  query,
  archived,
  onSearch,
  onArchived,
}: {
  query: string;
  archived: boolean;
  onSearch: (value: string) => void;
  onArchived: () => void;
}) {
  const scope = useAccountScope();
  const result = useInfiniteQuery(
    projectsQuery(scope.accountScope, query, archived),
  );
  // Activity can move rows between cursor requests. Render each authoritative ID once.
  const projects = [
    ...new Map(
      result.data?.pages
        .flatMap((page) => page.data)
        .map((project) => [project.id, project]),
    ).values(),
  ];
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold">Projects</h1>
      <Field>
        <FieldLabel htmlFor="project-search">Search Projects</FieldLabel>
        <Input
          id="project-search"
          type="search"
          value={query}
          onChange={(event) => onSearch(event.target.value)}
        />
      </Field>
      <div className="flex flex-wrap gap-3">
        <Button
          variant="outline"
          type="button"
          aria-pressed={archived}
          onClick={onArchived}
        >
          Include archived
        </Button>
        <Button
          variant="outline"
          type="button"
          disabled={result.isFetching}
          onClick={() => void result.refetch()}
        >
          Refresh Projects
        </Button>
      </div>
      {result.isPending && <p role="status">Loading Projects…</p>}
      {result.isFetching && !result.isPending && (
        <p role="status">
          {result.isFetchingNextPage
            ? "Loading more Projects…"
            : "Refreshing Projects…"}
        </p>
      )}
      {result.isError && (
        <ReadError
          error={result.error}
          retry={() => {
            void (result.isFetchNextPageError
              ? result.fetchNextPage()
              : result.refetch());
          }}
        />
      )}
      {result.isSuccess &&
        projects.length === 0 &&
        (query.trim() ? (
          <p>No Projects match this search.</p>
        ) : !archived ? (
          <p>
            No active Projects. Include archived Projects to find earlier work,
            or ask your connected AI assistant to start a Project.
          </p>
        ) : (
          <div className="space-y-3">
            <h2 className="text-xl font-semibold">
              Start with your AI assistant
            </h2>
            <p>
              Tell your connected assistant what you want to build and ask it to
              create a VibeEasy Project. Return here to open it.
            </p>
          </div>
        ))}
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        {projects.map((project) => (
          <Card key={project.id}>
            <CardHeader>
              <CardTitle>
                <Link
                  to="/projects/$projectId"
                  params={{ projectId: project.id }}
                  className="block truncate"
                  title={project.name}
                >
                  {project.name}
                </Link>
              </CardTitle>
              <CardDescription>
                {project.archived_at ? "Archived · " : ""}Last activity:{" "}
                <time dateTime={project.last_activity_at}>
                  {isValid(new Date(project.last_activity_at))
                    ? format(new Date(project.last_activity_at), "PPp")
                    : "Unavailable"}
                </time>
              </CardDescription>
            </CardHeader>
          </Card>
        ))}
      </div>
      {result.hasNextPage && (
        <Button
          type="button"
          disabled={result.isFetching}
          onClick={() => void result.fetchNextPage()}
        >
          {result.isFetchNextPageError
            ? "Retry loading more"
            : "Load more Projects"}
        </Button>
      )}
    </div>
  );
}

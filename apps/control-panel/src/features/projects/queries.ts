import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query/keys";
import { readProject, readProjects, readWorkspace } from "./api";

export function projectsQuery(scope: string, query: string, archived: boolean) {
  query = query.trim();
  return infiniteQueryOptions({
    queryKey: queryKeys.projectsInfinite(scope, query, archived),
    queryFn: ({ pageParam, signal }) =>
      readProjects(query, archived, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) =>
      page.has_more ? (page.next_cursor ?? undefined) : undefined,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
}
export function projectQuery(scope: string, projectId: string) {
  return queryOptions({
    queryKey: queryKeys.project(scope, projectId),
    queryFn: ({ signal }) => readProject(projectId, signal),
  });
}

export function workspaceQuery(scope: string, projectId: string) {
  return queryOptions({
    queryKey: queryKeys.workspace(scope, projectId),
    queryFn: ({ signal }) => readWorkspace(projectId, signal),
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
}

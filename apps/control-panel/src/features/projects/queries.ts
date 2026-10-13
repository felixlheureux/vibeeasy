import {
  type InfiniteData,
  infiniteQueryOptions,
  queryOptions,
} from "@tanstack/react-query";
import { dashboardQueryPolicy } from "@vibeeasy/config/browser";
import { queryKeys } from "@/lib/query/keys";
import { readProject, readProjects, readWorkspace } from "./api";
import { workingAppState } from "./readiness";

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
/** Only a complete unfiltered first page can establish account emptiness. */
export function isEmptyAccount(
  data: InfiniteData<Awaited<ReturnType<typeof readProjects>>> | undefined,
) {
  return (
    data?.pages.length === 1 &&
    data.pageParams.length === 1 &&
    data.pageParams[0] === undefined &&
    data.pages[0]?.data.length === 0 &&
    data.pages[0].has_more === false &&
    data.pages[0].next_cursor == null
  );
}

export function projectQuery(scope: string, projectId: string) {
  return queryOptions({
    queryKey: queryKeys.project(scope, projectId),
    queryFn: ({ signal }) => readProject(projectId, signal),
  });
}

export function workspaceQuery(
  scope: string,
  projectId: string,
  loaded = false,
  viewing = false,
) {
  return queryOptions({
    queryKey: queryKeys.workspace(scope, projectId),
    queryFn: ({ signal }) => readWorkspace(projectId, signal),
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    refetchInterval: (query) =>
      !loaded &&
      query.state.status === "success" &&
      viewing &&
      ["starting", "connecting"].includes(workingAppState(query.state.data))
        ? dashboardQueryPolicy.workingAppReadinessRefreshMs
        : false,
    refetchIntervalInBackground: false,
  });
}

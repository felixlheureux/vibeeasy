import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { dashboardQueryPolicy } from "@vibeeasy/config/browser";
import type { ProjectAccountTarget } from "@vibeeasy/contracts";
import { queryKeys } from "@/lib/query/keys";
import {
  readProject,
  readProjectAccounts,
  readProjects,
  readWorkspace,
} from "./api";
import { workingAppState } from "./readiness";

export function projectAccountsQuery(
  scope: string,
  projectId: string,
  target: ProjectAccountTarget,
) {
  return queryOptions({
    queryKey: queryKeys.projectAccounts(scope, projectId, target),
    queryFn: ({ signal }) => readProjectAccounts(projectId, target, signal),
    retry: false,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
}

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

export function workspaceQuery(
  scope: string,
  projectId: string,
  loaded = false,
) {
  return queryOptions({
    queryKey: queryKeys.workspace(scope, projectId),
    queryFn: ({ signal }) => readWorkspace(projectId, signal),
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    refetchInterval: (query) =>
      !loaded &&
      query.state.status === "success" &&
      ["starting", "connecting"].includes(workingAppState(query.state.data))
        ? dashboardQueryPolicy.workingAppReadinessRefreshMs
        : false,
    refetchIntervalInBackground: false,
  });
}

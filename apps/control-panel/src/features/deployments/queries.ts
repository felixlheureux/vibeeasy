import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { dashboardQueryPolicy } from "@vibeeasy/config/browser";
import type { DeploymentResource } from "@vibeeasy/contracts";
import { queryKeys } from "@/lib/query/keys";
import { readDeployment, readDeployments, readProduction } from "./api";

function activeReleaseInterval(release: DeploymentResource | null | undefined) {
  return release &&
    ["queued", "running", "reconciling", "cancel_requested"].includes(
      release.status,
    )
    ? dashboardQueryPolicy.activeReleaseRefreshMs
    : false;
}

export function productionQuery(scope: string, projectId: string) {
  return queryOptions({
    queryKey: queryKeys.production(scope, projectId),
    queryFn: ({ signal }) => readProduction(projectId, signal),
    refetchInterval: (query) =>
      query.state.status !== "error" &&
      [
        query.state.data?.current,
        query.state.data?.desired,
        query.state.data?.latest,
      ].some((release) => activeReleaseInterval(release) !== false)
        ? dashboardQueryPolicy.activeReleaseRefreshMs
        : false,
    refetchIntervalInBackground: false,
  });
}
export function deploymentsQuery(scope: string, projectId: string) {
  return infiniteQueryOptions({
    queryKey: queryKeys.deploymentsInfinite(scope, projectId),
    queryFn: ({ pageParam, signal }) =>
      readDeployments(projectId, pageParam, signal),
    refetchInterval: (query) =>
      query.state.status !== "error" &&
      query.state.data?.pages.some((page) =>
        page.deployments.some(
          (release) => activeReleaseInterval(release) !== false,
        ),
      )
        ? dashboardQueryPolicy.activeReleaseRefreshMs
        : false,
    refetchIntervalInBackground: false,
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) =>
      page.has_more ? (page.next_cursor ?? undefined) : undefined,
  });
}
export function deploymentQuery(
  scope: string,
  projectId: string,
  deploymentId: string,
) {
  return queryOptions({
    queryKey: queryKeys.deployment(scope, projectId, deploymentId),
    queryFn: ({ signal }) => readDeployment(projectId, deploymentId, signal),
    refetchInterval: (query) =>
      query.state.status === "error"
        ? false
        : activeReleaseInterval(query.state.data),
    refetchIntervalInBackground: false,
  });
}

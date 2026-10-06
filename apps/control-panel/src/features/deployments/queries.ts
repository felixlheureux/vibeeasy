import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query/keys";
import { readDeployment, readDeployments, readProduction } from "./api";

export function productionQuery(scope: string, projectId: string) {
  return queryOptions({
    queryKey: queryKeys.production(scope, projectId),
    queryFn: ({ signal }) => readProduction(projectId, signal),
  });
}
export function deploymentsQuery(scope: string, projectId: string) {
  return infiniteQueryOptions({
    queryKey: queryKeys.deploymentsInfinite(scope, projectId),
    queryFn: ({ pageParam, signal }) =>
      readDeployments(projectId, pageParam, signal),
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
  });
}

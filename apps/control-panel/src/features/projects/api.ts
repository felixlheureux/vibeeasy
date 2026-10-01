import {
  asProjectId,
  ListProjectsInputSchema,
  ProjectResourceSchema,
  ProjectsListRestResponseSchema,
  SearchProjectsInputSchema,
} from "@vibeeasy/contracts";
import { getJson } from "@/lib/api/client";

export function readProjects(
  query: string,
  archived: boolean,
  cursor: string | undefined,
  signal: AbortSignal,
) {
  const input = query
    ? SearchProjectsInputSchema.parse({
        query,
        include_archived: archived,
        cursor,
      })
    : ListProjectsInputSchema.parse({ include_archived: archived, cursor });
  const params = new URLSearchParams({
    include_archived: String(input.include_archived),
  });
  if (query) params.set("q", query);
  if (input.cursor) params.set("cursor", input.cursor);
  return getJson(
    `/api/projects?${params}`,
    ProjectsListRestResponseSchema,
    signal,
  );
}

export function readProject(projectId: string, signal: AbortSignal) {
  return getJson(
    `/api/projects/${asProjectId(projectId)}`,
    ProjectResourceSchema,
    signal,
  );
}

import {
  asProjectId,
  EnableProjectDatabaseInputSchema,
  ListProjectsInputSchema,
  ProjectResourceSchema,
  ProjectsListRestResponseSchema,
  SearchProjectsInputSchema,
  WorkspacePreviewInputSchema,
  WorkspacePreviewResultSchema,
  WorkspaceStateSchema,
} from "@vibeeasy/contracts";
import {
  ContractFailure,
  getJson,
  MutationOutcomeUnknown,
  postJson,
} from "@/lib/api/client";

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

export async function readProject(projectId: string, signal: AbortSignal) {
  const project = await getJson(
    `/api/projects/${asProjectId(projectId)}`,
    ProjectResourceSchema,
    signal,
  );
  if (project.id !== projectId) throw new ContractFailure();
  return project;
}

export function readWorkspace(projectId: string, signal: AbortSignal) {
  return getJson(
    `/api/projects/${asProjectId(projectId)}/workspace`,
    WorkspaceStateSchema,
    signal,
  );
}

// Deliberately outside Query/mutation caches: the result contains a navigation capability.
export function requestPreviewUrl(projectId: string, signal: AbortSignal) {
  return postJson(
    `/api/projects/${asProjectId(projectId)}/workspace/preview-url`,
    { project_id: projectId },
    WorkspacePreviewInputSchema,
    WorkspacePreviewResultSchema,
    signal,
  );
}

export async function enableProjectDatabase(
  projectId: string,
  signal: AbortSignal,
) {
  const project = await postJson(
    `/api/projects/${asProjectId(projectId)}/database/enable`,
    {},
    EnableProjectDatabaseInputSchema.omit({ project_id: true }),
    ProjectResourceSchema,
    signal,
  );
  if (project.id !== projectId || !project.database_enabled)
    throw new MutationOutcomeUnknown();
  return project;
}

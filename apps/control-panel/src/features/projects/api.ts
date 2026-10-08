import {
  asProjectId,
  EnableProjectDatabaseInputSchema,
  ListProjectsInputSchema,
  type ProjectAccountCreate,
  ProjectAccountCreateSchema,
  ProjectAccountOperationSchema,
  type ProjectAccountReset,
  ProjectAccountResetSchema,
  ProjectAccountStatusSchema,
  type ProjectAccountTarget,
  ProjectAccountTargetSchema,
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
  postJsonOrNoContent,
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

function accountsPath(projectId: string, target: ProjectAccountTarget) {
  return `/api/projects/${asProjectId(projectId)}/accounts/${ProjectAccountTargetSchema.parse(target)}`;
}

export async function readProjectAccounts(
  projectId: string,
  target: ProjectAccountTarget,
  signal: AbortSignal,
) {
  const status = await getJson(
    accountsPath(projectId, target),
    ProjectAccountStatusSchema,
    signal,
  );
  if (status.target !== target) throw new ContractFailure();
  return status;
}

// Call directly from the transient form owner, never from Query mutation state.
export async function createProjectFirstUser(
  projectId: string,
  target: ProjectAccountTarget,
  input: ProjectAccountCreate,
  signal: AbortSignal,
) {
  const result = await postJsonOrNoContent(
    `${accountsPath(projectId, target)}/first-user`,
    input,
    ProjectAccountCreateSchema,
    ProjectAccountOperationSchema,
    signal,
  );
  if (
    result &&
    (result.status.target !== target ||
      result.state === "created" ||
      result.state === "reset")
  )
    throw new MutationOutcomeUnknown();
  return result;
}

export async function resetProjectFirstUserPassword(
  projectId: string,
  target: ProjectAccountTarget,
  input: ProjectAccountReset,
  signal: AbortSignal,
) {
  const result = await postJsonOrNoContent(
    `${accountsPath(projectId, target)}/reset-password`,
    input,
    ProjectAccountResetSchema,
    ProjectAccountOperationSchema,
    signal,
  );
  if (
    result &&
    (result.status.target !== target ||
      result.state === "created" ||
      result.state === "reset")
  )
    throw new MutationOutcomeUnknown();
  return result;
}

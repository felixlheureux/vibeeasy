import {
  asProjectId,
  EnableProjectDatabaseInputSchema,
  ListProjectsInputSchema,
  ProjectResourceSchema,
  ProjectsListRestResponseSchema,
  SearchProjectsInputSchema,
  WorkspacePreviewInputSchema,
  WorkspacePreviewResultSchema,
  WorkspacePreviewStartInputSchema,
  WorkspacePreviewStartResultSchema,
  WorkspaceStateSchema,
} from "@vibeeasy/contracts";
import {
  ContractFailure,
  getJson,
  getStream,
  MutationOutcomeUnknown,
  postJson,
} from "@/lib/api/client";
import { checkpointArchiveToZip } from "./source-download/archive";
import { validateArchiveMetadata } from "./source-download/errors";

export async function downloadProjectSource(
  projectId: string,
  signal: AbortSignal,
) {
  const response = await getStream(
    `/api/projects/${asProjectId(projectId)}/source-archive`,
    signal,
  );
  try {
    const length = response.headers.get("X-VibeEasy-Source-Size") ?? "";
    const metadata = {
      size: /^\d+$/.test(length) ? Number(length) : NaN,
      sha256: response.headers.get("X-VibeEasy-Source-SHA256") ?? "",
    };
    validateArchiveMetadata(metadata);
    const framedLength = response.headers.get("Content-Length");
    if (framedLength !== null && framedLength !== length)
      throw new ContractFailure();
    const commit = response.headers.get("X-VibeEasy-Source-Commit") ?? "";
    if (
      !/^[a-f0-9]{40}$/.test(commit) ||
      response.headers.get("Content-Type") !== "application/octet-stream" ||
      !response.body
    )
      throw new ContractFailure();
    const blob = await checkpointArchiveToZip(response.body, metadata, signal);
    return { blob, commit };
  } catch (error) {
    await response.body?.cancel().catch(() => {});
    throw error;
  }
}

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

// Explicit human intent; callers retain the private result only for current navigation.
export function requestPreviewStart(projectId: string, signal: AbortSignal) {
  return postJson(
    `/api/projects/${asProjectId(projectId)}/workspace/preview-start`,
    { project_id: projectId },
    WorkspacePreviewStartInputSchema,
    WorkspacePreviewStartResultSchema,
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

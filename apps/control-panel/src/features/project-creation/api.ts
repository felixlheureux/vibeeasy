import {
  type ControlPanelCreateProjectInput,
  ControlPanelCreateProjectInputSchema,
  ProjectCreationCatalogSchema,
  ProjectResourceSchema,
  parseProjectId,
} from "@vibeeasy/contracts";
import { getJson, MutationOutcomeUnknown, postJson } from "@/lib/api/client";

export function readCreationCatalog(signal: AbortSignal) {
  return getJson("/api/project-creation", ProjectCreationCatalogSchema, signal);
}

export async function createProject(
  input: ControlPanelCreateProjectInput,
  signal: AbortSignal,
) {
  const project = await postJson(
    "/api/projects",
    input,
    ControlPanelCreateProjectInputSchema,
    ProjectResourceSchema,
    signal,
  );
  try {
    parseProjectId(project.id);
  } catch {
    throw new MutationOutcomeUnknown();
  }
  if (
    project.name !== input.name ||
    project.database_enabled !== input.database_enabled ||
    project.archived_at
  )
    throw new MutationOutcomeUnknown();
  return project;
}

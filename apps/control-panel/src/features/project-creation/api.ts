import {
  type ControlPanelCreateProjectInput,
  ControlPanelCreateProjectInputSchema,
  ProjectCreationCatalogSchema,
  ProjectResourceSchema,
  parseProjectId,
} from "@vibeeasy/contracts";
import {
  ContractFailure,
  getJson,
  MutationOutcomeUnknown,
  postJson,
} from "@/lib/api/client";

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
  } catch (cause) {
    throw new MutationOutcomeUnknown(
      new ContractFailure({ stage: "response.identity" }, { cause }),
    );
  }
  if (
    project.name !== input.name ||
    project.database_enabled !== input.database_enabled ||
    project.archived_at
  )
    throw new MutationOutcomeUnknown(
      new ContractFailure(
        { stage: "response.identity" },
        {
          cause: new Error(
            "Created Project result does not match submitted identity/state",
          ),
        },
      ),
    );
  return project;
}

import type { McpServer } from "@modelcontextprotocol/server";
import {
  ArchiveProjectInputSchema,
  CreateProjectInputSchema,
  EnableProjectDatabaseInputSchema,
  InspectProjectInputSchema,
  ListProjectsInputSchema,
  ProjectCatalogInputSchema,
  ProjectCreationCatalogSchema,
  ProjectResourceSchema,
  type ProjectsListResult,
  ProjectsListResultSchema,
  RenameProjectInputSchema,
  ReopenProjectInputSchema,
  SearchProjectsInputSchema,
} from "@vibeeasy/contracts";
import { modelRows, modelValue } from "../mcp/model-text.js";
import { registerVibeEasyTool } from "../mcp/registry.js";
import type { McpToolRunner } from "../mcp/runner.js";
import type { Principal } from "../principal.js";
import type { ProjectsService } from "./service.js";

function projectsText(result: ProjectsListResult) {
  return modelRows(
    `Found ${result.projects.length} Project(s).\nMore results available: ${result.has_more ? "yes" : "no"}\nnext_cursor: ${result.next_cursor ?? "none"}`,
    (function* () {
      for (const project of result.projects) {
        yield `- ${modelValue(project.name)} — project_id: ${project.id}; database_enabled: ${project.database_enabled}; archived: ${Boolean(project.archived_at)}`;
      }
    })(),
    "Narrow the search or request a smaller limit to inspect omitted Projects in this page; next_cursor advances beyond this page.",
  );
}

export function registerProjectsMcpTools(
  server: McpServer,
  projects: Pick<
    ProjectsService,
    | "creationCatalog"
    | "create"
    | "list"
    | "search"
    | "get"
    | "rename"
    | "archive"
    | "reopen"
    | "enableDatabase"
  >,
  actor: Principal,
  run: McpToolRunner,
) {
  registerVibeEasyTool(
    server,
    run,
    {
      name: "projects.catalog",
      description:
        "Choose an included starter from the user's goal using best_for; avoid routine framework questions. Read current availability and capability rights. No creation or purchase; mutation rechecks policy and quota.",
      scope: "projects:read",
      inputSchema: ProjectCatalogInputSchema,
      outputSchema: ProjectCreationCatalogSchema,
      consequence: "READ",
      retry: "safe",
      bounded: true,
    },
    () => projects.creationCatalog(actor),
    {
      summary: (catalog) =>
        modelRows(
          `Published starters: ${catalog.templates.length}. Choose from the user's goal, not a technical interview. This read creates nothing. Availability is advisory; creation rechecks membership, policy and quota. Restricted or unknown rights: ask the human to use the dashboard; never purchase or invent prices.`,
          catalog.templates.map(
            (entry) =>
              `- ${modelValue(entry.name)}; key: ${entry.key}; best_for: ${modelValue(entry.best_for)}; description: ${modelValue(entry.description)}; inclusion: ${entry.inclusion ?? "unknown"}; available: ${entry.availability?.available ?? false}; reason: ${entry.availability?.reason ?? "none"}; Database supported: ${entry.database.supported ?? false}, inclusion: ${entry.database.inclusion ?? "unknown"}, available: ${entry.database.available}, required: ${entry.database.required}, default_enabled: ${entry.database.default_enabled}; Accounts supported: ${entry.accounts.supported ?? false}, inclusion: ${entry.accounts.inclusion ?? "unknown"}, available: ${entry.accounts.available}, required: ${entry.accounts.required}, default_enabled: ${entry.accounts.default_enabled}, public_signup_default: ${entry.accounts.public_signup_default ?? "none"}; coming_later: ${entry.coming_later.join(", ") || "none"}`,
          ),
          "Read the catalog again for current policy; absence is not a transport error.",
        ),
    },
  );

  registerVibeEasyTool(
    server,
    run,
    {
      name: "projects.create",
      description:
        "Explicit new-app intent: included catalog. Manual/existing: verify ID; never recreate. No brainstorm/buy. Lost response: search/inspect same intent; never rename to retry.",
      scope: "projects:write",
      inputSchema: CreateProjectInputSchema,
      outputSchema: ProjectResourceSchema,
      consequence: "DURABLE_DEVELOPMENT_WRITE",
      retry: "inspect_first",
      bounded: false,
      annotations: { openWorldHint: false, idempotentHint: false },
    },
    (input) => projects.create(actor, input),
    {
      summary: (project) =>
        modelRows(
          `Project ${modelValue(project.name)}; project_id: ${project.id}; database_enabled: ${project.database_enabled}. Metadata created or recovered; Creation does not establish Working or Live readiness. Continue with workspace.read using this project_id. No runtime or release started.`,
          [],
          "Inspect this Project before continuing.",
        ),
    },
  );

  registerVibeEasyTool(
    server,
    run,
    {
      name: "projects.list",
      description: "List recent projects. Errors are not empty lists.",
      scope: "projects:read",
      inputSchema: ListProjectsInputSchema,
      outputSchema: ProjectsListResultSchema,
      consequence: "READ",
      retry: "safe",
      bounded: true,
    },
    async (input) => {
      const result = await projects.list(actor, {
        cursor: input.cursor,
        limit: input.limit,
        includeArchived: input.include_archived,
      });
      return {
        projects: result.projects,
        next_cursor: result.next_cursor,
        has_more: result.has_more,
      };
    },
    {
      summary: projectsText,
    },
  );

  registerVibeEasyTool(
    server,
    run,
    {
      name: "projects.search",
      description: "Search by literal name or slug; clarify ambiguous matches.",
      scope: "projects:read",
      inputSchema: SearchProjectsInputSchema,
      outputSchema: ProjectsListResultSchema,
      consequence: "READ",
      retry: "safe",
      bounded: true,
    },
    async (input) => {
      const result = await projects.search(actor, {
        query: input.query,
        cursor: input.cursor,
        limit: input.limit,
        includeArchived: input.include_archived,
      });
      return {
        projects: result.projects,
        next_cursor: result.next_cursor,
        has_more: result.has_more,
      };
    },
    {
      summary: projectsText,
    },
  );

  registerVibeEasyTool(
    server,
    run,
    {
      name: "projects.inspect",
      description: "Inspect a project the actor can access.",
      scope: "projects:read",
      inputSchema: InspectProjectInputSchema,
      outputSchema: ProjectResourceSchema,
      consequence: "READ",
      retry: "safe",
      bounded: false,
    },
    ({ project_id }) => projects.get(actor, project_id),
    {
      summary: (project) =>
        modelRows(
          `Project ${modelValue(project.name)} (${project.id}); database_enabled: ${project.database_enabled}; archived: ${Boolean(project.archived_at)}`,
          [],
          "Inspect the Project for full metadata.",
        ),
    },
  );

  registerVibeEasyTool(
    server,
    run,
    {
      name: "projects.database.enable",
      description:
        "Enable included Database before DB source. No source edits/Live DB creation. If docs/database.md exists, read it before DB config/schema/migrations with workspace tools. First DB release creates Live DB. Denied/unconfirmed access: human dashboard; never purchase/upgrade.",
      scope: "projects:write",
      inputSchema: EnableProjectDatabaseInputSchema,
      outputSchema: ProjectResourceSchema,
      consequence: "DURABLE_DEVELOPMENT_WRITE",
      retry: "safe",
      bounded: false,
      annotations: { openWorldHint: false },
    },
    ({ project_id }) => projects.enableDatabase(actor, project_id),
    {
      summary: (project) =>
        modelRows(
          `Project ${modelValue(project.name)} (${project.id}); database_enabled: ${project.database_enabled}. Database capability enabled. No source files were changed and no Live DB created. If this Project contains docs/database.md, read it before adding the DB binding, schema and migrations with workspace tools; the first released checkpoint using DB creates the Live DB.`,
          [],
          "Inspect the Project for full metadata.",
        ),
    },
  );

  registerVibeEasyTool(
    server,
    run,
    {
      name: "projects.rename",
      description:
        "Rename an active Project; changes name/slug, preserves identity.",
      scope: "projects:write",
      inputSchema: RenameProjectInputSchema,
      outputSchema: ProjectResourceSchema,
      consequence: "DEVELOPMENT_WRITE",
      retry: "safe",
      bounded: false,
    },
    ({ project_id, name }) => projects.rename(actor, project_id, { name }),
    {
      summary: (project) =>
        modelRows(
          `Renamed project to ${modelValue(project.name)} (${project.id}); database_enabled: ${project.database_enabled}; archived: ${Boolean(project.archived_at)}`,
          [],
          "Inspect the Project for full metadata.",
        ),
    },
  );

  registerVibeEasyTool(
    server,
    run,
    {
      name: "projects.archive",
      description:
        "Archive a project logically. Archived projects are protected from accidental mutation and excluded from default listings.",
      scope: "projects:write",
      inputSchema: ArchiveProjectInputSchema,
      outputSchema: ProjectResourceSchema,
      consequence: "LIFECYCLE_DESTRUCTIVE",
      retry: "safe",
      bounded: false,
    },
    ({ project_id }) => projects.archive(actor, project_id),
    {
      summary: (project) =>
        modelRows(
          `Archived project ${modelValue(project.name)} (${project.id}); database_enabled: ${project.database_enabled}; archived: ${Boolean(project.archived_at)}`,
          [],
          "Inspect the Project for full metadata.",
        ),
    },
  );

  registerVibeEasyTool(
    server,
    run,
    {
      name: "projects.reopen",
      description: "Reopen an archived project, restoring it to active status.",
      scope: "projects:write",
      inputSchema: ReopenProjectInputSchema,
      outputSchema: ProjectResourceSchema,
      consequence: "DEVELOPMENT_WRITE",
      retry: "safe",
      bounded: false,
    },
    ({ project_id }) => projects.reopen(actor, project_id),
    {
      summary: (project) =>
        modelRows(
          `Reopened project ${modelValue(project.name)} (${project.id}); database_enabled: ${project.database_enabled}; archived: ${Boolean(project.archived_at)}`,
          [],
          "Inspect the Project for full metadata.",
        ),
    },
  );

  return server;
}

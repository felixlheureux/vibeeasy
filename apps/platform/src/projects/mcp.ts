import type { McpServer } from "@modelcontextprotocol/server";
import {
  ArchiveProjectInputSchema,
  CreateProjectInputSchema,
  EnableProjectDatabaseInputSchema,
  InspectProjectInputSchema,
  ListProjectsInputSchema,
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
    | "list"
    | "search"
    | "get"
    | "create"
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
      name: "projects.create",
      description:
        "Create for explicit build intent with name; ownership automatic, app default. Same normalized name may recover existing intent; no idempotency key required.",
      scope: "projects:write",
      inputSchema: CreateProjectInputSchema,
      outputSchema: ProjectResourceSchema,
      consequence: "DURABLE_DEVELOPMENT_WRITE",
      retry: "durable_intent",
      bounded: false,
    },
    (input) => projects.create(actor, input),
    {
      summary: (project) =>
        modelRows(
          `Created project ${modelValue(project.name)} (${project.id}); database_enabled: ${project.database_enabled}; archived: ${Boolean(project.archived_at)}`,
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
        "Enable before adding canonical DB source to a database-disabled Project. Changes capability only; no source edits or Live DB creation. If docs/database.md exists, read it before adding DB config/schema/migrations with workspace tools; the first DB-using release creates the Live DB.",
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

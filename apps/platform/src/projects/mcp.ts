import type { McpServer } from "@modelcontextprotocol/server";
import {
  CreateProjectInputSchema,
  InspectProjectInputSchema,
  ListProjectsInputSchema,
  ProjectResourceSchema,
  ProjectsListResultSchema,
  SearchProjectsInputSchema,
} from "@vibeeasy/protocol";
import { registerVibeEasyTool } from "../mcp/registry.js";
import type { McpToolRunner } from "../mcp/runner.js";
import type { Principal } from "../principal.js";
import type { ProjectsService } from "./service.js";

export function registerProjectsMcpTools(
  server: McpServer,
  projects: ProjectsService,
  actor: Principal,
  run: McpToolRunner,
) {
  registerVibeEasyTool(
    server,
    run,
    {
      name: "projects.list",
      description:
        "List recent projects in the personal workspace ordered by last activity.",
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
      summary: (result) => {
        const projectList = result?.projects ?? [];
        return projectList.length === 0
          ? "No projects found."
          : `Found ${projectList.length} project(s)${result?.has_more ? " (more available)" : ""}: ${projectList.map((p) => `${p.name} (${p.id})`).join(", ")}`;
      },
    },
  );

  registerVibeEasyTool(
    server,
    run,
    {
      name: "projects.search",
      description:
        "Search projects in the personal workspace by literal name or slug query.",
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
      summary: (result) => {
        const projectList = result?.projects ?? [];
        return projectList.length === 0
          ? "No projects found matching search query."
          : `Found ${projectList.length} project(s)${result?.has_more ? " (more available)" : ""}: ${projectList.map((p) => `${p.name} (${p.id})`).join(", ")}`;
      },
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
      summary: (project) => `Project ${project.name} (${project.id})`,
    },
  );

  registerVibeEasyTool(
    server,
    run,
    {
      name: "projects.create",
      description:
        "Create a project and its managed source repository in the personal workspace.",
      scope: "projects:write",
      inputSchema: CreateProjectInputSchema,
      outputSchema: ProjectResourceSchema,
      consequence: "DURABLE_DEVELOPMENT_WRITE",
      retry: "durable_intent",
      bounded: false,
    },
    (input) => projects.create(actor, input),
    {
      summary: (project) => `Created project ${project.name} (${project.id})`,
    },
  );

  return server;
}

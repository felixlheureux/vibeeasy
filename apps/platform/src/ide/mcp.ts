import type { McpServer } from "@modelcontextprotocol/server";
import {
  CodeDiagnosticsInputSchema,
  CodeDiagnosticsResultSchema,
  CodeLocationInputSchema,
  CodeLocationsResultSchema,
  CodeOutlineInputSchema,
  CodeOutlineResultSchema,
  WorkspaceCheckpointInputSchema,
  WorkspaceCheckpointResultSchema,
  WorkspaceEditInputSchema,
  WorkspaceEditResultSchema,
  WorkspaceEnsureInputSchema,
  WorkspaceEnsureResultSchema,
  WorkspaceExecInputSchema,
  WorkspaceExecResultSchema,
  WorkspaceListInputSchema,
  WorkspaceListResultSchema,
  WorkspaceLogsInputSchema,
  WorkspaceLogsResultSchema,
  WorkspaceProcessesInputSchema,
  WorkspaceProcessesResultSchema,
  WorkspaceReadInputSchema,
  WorkspaceStateSchema,
  WorkspaceStatusInputSchema,
  WorkspaceTextSliceSchema,
  WorkspaceWriteInputSchema,
  WorkspaceWriteResultSchema,
} from "@vibeeasy/contracts";
import { registerVibeEasyTool } from "../mcp/registry.js";
import type { McpToolRunner } from "../mcp/runner.js";
import type { Principal } from "../principal.js";
import type { HeadlessIdeService } from "./service.js";

export function registerIdeMcpTools(
  server: McpServer,
  ide: HeadlessIdeService,
  actor: Principal,
  run: McpToolRunner,
) {
  registerVibeEasyTool(
    server,
    run,
    {
      name: "code.diagnostics",
      description:
        "Advisory TS diagnostics; use workspace.exec for builds/tests.",
      scope: "workspace:read",
      inputSchema: CodeDiagnosticsInputSchema,
      outputSchema: CodeDiagnosticsResultSchema,
      consequence: "READ",
      retry: "safe",
      bounded: true,
    },
    ({ project_id, scope, limit }) =>
      ide.diagnostics(actor, project_id, scope, limit),
    {
      summary: (result) =>
        `${result.diagnostics.length} diagnostic(s) in ${result.scanned_files} file(s)${result.truncated ? " [truncated]" : ""}.`,
    },
  );

  for (const kind of ["definition", "references"] as const) {
    registerVibeEasyTool(
      server,
      run,
      {
        name: `code.${kind}`,
        description: `Find ${kind === "definition" ? "definitions" : "references"} at a source position; bounded workspace locations, external counts. Narrow truncated queries.`,
        scope: "workspace:read",
        inputSchema: CodeLocationInputSchema,
        outputSchema: CodeLocationsResultSchema,
        consequence: "READ",
        retry: "safe",
        bounded: true,
      },
      ({ project_id, path, line, character }) =>
        ide[kind](actor, project_id, path, line, character),
      {
        summary: (result) =>
          `Found ${result.locations.length} location(s)${result.truncated ? " [truncated]" : ""}; ${result.external_omitted} external location(s) omitted.`,
      },
    );
  }

  registerVibeEasyTool(
    server,
    run,
    {
      name: "code.outline",
      description:
        "Bounded TS/JS symbols; prepares cold source itself. Truncation means incomplete, not absence.",
      scope: "workspace:read",
      inputSchema: CodeOutlineInputSchema,
      outputSchema: CodeOutlineResultSchema,
      consequence: "READ",
      retry: "safe",
      bounded: true,
    },
    ({ project_id, path }) => ide.outline(actor, project_id, path),
    {
      summary: (result) =>
        `Found ${result.symbols.length} symbol(s)${result.truncated ? " [truncated]" : ""}.`,
    },
  );

  registerVibeEasyTool(
    server,
    run,
    {
      name: "workspace.status",
      description:
        "Inspect the development workspace without waking compute. Safe to retry.",
      scope: "workspace:read",
      inputSchema: WorkspaceStatusInputSchema,
      outputSchema: WorkspaceStateSchema,
      consequence: "READ",
      retry: "safe",
      bounded: false,
    },
    ({ project_id }) => ide.state(actor, project_id),
    {
      summary: (result) => `Workspace status: ${result.workspace.status}`,
    },
  );

  registerVibeEasyTool(
    server,
    run,
    {
      name: "workspace.ensure",
      description:
        "Prepare workspace/preview, dependencies and dev server. Per-error retry guidance wins; inspect outcome_unknown before replay.",
      scope: "workspace:write",
      inputSchema: WorkspaceEnsureInputSchema,
      outputSchema: WorkspaceEnsureResultSchema,
      consequence: "DEVELOPMENT_WRITE",
      retry: "safe",
      bounded: false,
    },
    ({ project_id }) => ide.ensure(actor, project_id),
    {
      summary: (result) =>
        `Workspace ready. Preview URL: ${result.preview_url}`,
    },
  );

  registerVibeEasyTool(
    server,
    run,
    {
      name: "workspace.read",
      description:
        "Read bounded UTF-8 source/PROJECT.md; prepares cold source itself. Failed reads are not absence; never replace from incomplete reads.",
      scope: "workspace:read",
      inputSchema: WorkspaceReadInputSchema,
      outputSchema: WorkspaceTextSliceSchema,
      consequence: "READ",
      retry: "safe",
      bounded: true,
    },
    ({ project_id, path, start_line, end_line, limit }) =>
      ide.readText(actor, project_id, path, {
        start_line,
        end_line,
        limit,
      }),
    {
      summary: (result) =>
        `Read ${result.path} (lines ${result.start_line}-${result.end_line} of ${result.total_lines})${result.truncated ? " [truncated]" : ""}`,
    },
  );

  registerVibeEasyTool(
    server,
    run,
    {
      name: "workspace.write",
      description:
        "Replace a UTF-8 file. Retry only if the same complete content is still intended.",
      scope: "workspace:write",
      inputSchema: WorkspaceWriteInputSchema,
      outputSchema: WorkspaceWriteResultSchema,
      consequence: "DEVELOPMENT_WRITE",
      retry: "safe",
      bounded: false,
      annotations: {
        destructiveHint: true,
        openWorldHint: false,
      },
    },
    async ({ project_id, path, content }) => {
      await ide.writeFile(
        actor,
        project_id,
        path,
        new TextEncoder().encode(content),
      );
      return { path, written: true as const };
    },
    {
      summary: (result) => `Wrote ${result.path}`,
    },
  );

  registerVibeEasyTool(
    server,
    run,
    {
      name: "workspace.edit",
      description:
        "Replace uniquely matching text; read first, preserve user content, re-read conflicts. workspace.write creates/replaces files.",
      scope: "workspace:write",
      inputSchema: WorkspaceEditInputSchema,
      outputSchema: WorkspaceEditResultSchema,
      consequence: "DEVELOPMENT_WRITE",
      retry: "inspect_first",
      bounded: true,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    ({ project_id, path, old_text, new_text, replace_all }) =>
      ide.editFile(actor, project_id, {
        path,
        old_text,
        new_text,
        replace_all,
      }),
    {
      summary: (result) =>
        `Edited ${result.path} (${result.replacements} replacement(s), changed: ${result.changed})`,
    },
  );

  registerVibeEasyTool(
    server,
    run,
    {
      name: "workspace.list",
      description:
        "List directory children; root default. If truncated, narrow or use workspace.exec.",
      scope: "workspace:read",
      inputSchema: WorkspaceListInputSchema,
      outputSchema: WorkspaceListResultSchema,
      consequence: "READ",
      retry: "safe",
      bounded: true,
    },
    async ({ project_id, path }) => ide.listFiles(actor, project_id, path),
    {
      summary: (result) =>
        `Listed ${result.files.length} entries${result.truncated ? "; truncated: list a child directory or use bounded workspace.exec inspection" : "; complete"}`,
    },
  );

  registerVibeEasyTool(
    server,
    run,
    {
      name: "workspace.exec",
      description:
        "Run bounded foreground argv in /workspace/project; not exactly-once. Unknown outcome: inspect relevant state before replay; processes cannot prove non-execution.",
      scope: "workspace:exec",
      inputSchema: WorkspaceExecInputSchema,
      outputSchema: WorkspaceExecResultSchema,
      consequence: "DEVELOPMENT_WRITE",
      retry: "inspect_first",
      bounded: true,
      annotations: {
        destructiveHint: true,
        idempotentHint: false,
      },
    },
    ({ project_id, argv }) =>
      ide.exec(actor, project_id, argv as [string, ...string[]]),
    {
      summary: (result) =>
        `${result.execution_outcome === "unknown" ? "Command outcome unknown; inspect before replay" : `Command exited with code ${result.exit_code} (completed)`}${result.timed_out ? " [timed out]" : ""}${result.truncated ? " [truncated]" : ""}.`,
    },
  );

  registerVibeEasyTool(
    server,
    run,
    {
      name: "workspace.logs",
      description:
        "Observe bounded dev-server logs without waking compute; not prior command output or proof of a save.",
      scope: "workspace:read",
      inputSchema: WorkspaceLogsInputSchema,
      outputSchema: WorkspaceLogsResultSchema,
      consequence: "READ",
      retry: "safe",
      bounded: true,
    },
    ({ project_id }) => ide.logs(actor, project_id),
    {
      summary: (result) =>
        `Process logs (${result.status})${result.truncated ? " [truncated]" : ""}.`,
    },
  );

  registerVibeEasyTool(
    server,
    run,
    {
      name: "workspace.processes",
      description:
        "Observe processes without waking; no proof of command non-execution or checkpoint durability.",
      scope: "workspace:read",
      inputSchema: WorkspaceProcessesInputSchema,
      outputSchema: WorkspaceProcessesResultSchema,
      consequence: "READ",
      retry: "safe",
      bounded: true,
    },
    async ({ project_id }) => ({
      processes: await ide.processes(actor, project_id),
    }),
    {
      summary: (result) => `${result.processes.length} observed process(es).`,
    },
  );

  registerVibeEasyTool(
    server,
    run,
    {
      name: "workspace.checkpoint",
      description:
        "Save source/PROJECT.md and local D1, not production. checkpoint_runtime_unavailable means saved: ensure preview, do not resave. Unknown durability needs inspection.",
      scope: "workspace:write",
      inputSchema: WorkspaceCheckpointInputSchema,
      outputSchema: WorkspaceCheckpointResultSchema,
      consequence: "DURABLE_DEVELOPMENT_WRITE",
      retry: "safe",
      bounded: false,
    },
    async ({ project_id, message }) => {
      await ide.checkpoint(actor, project_id, message);
      return { checkpointed: true as const };
    },
    {
      summary: () =>
        "Saved development checkpoint; not published to production.",
    },
  );

  return server;
}

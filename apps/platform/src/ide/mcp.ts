import type { McpServer } from "@modelcontextprotocol/server";
import {
  WorkspaceCheckpointInputSchema,
  WorkspaceCheckpointResultSchema,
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
} from "@vibeeasy/protocol";
import type { Actor } from "../apps/service.js";
import type { McpToolRunner } from "../mcp/runner.js";
import type { HeadlessIdeService } from "./service.js";

function readOnlyAnnotations() {
  return {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  } as const;
}

export function registerIdeMcpTools(
  server: McpServer,
  ide: HeadlessIdeService,
  actor: Actor,
  run: McpToolRunner,
) {
  server.registerTool(
    "workspace.status",
    {
      description:
        "Inspect the development workspace without waking compute. Safe to retry.",
      inputSchema: WorkspaceStatusInputSchema,
      outputSchema: WorkspaceStateSchema,
      annotations: readOnlyAnnotations(),
    },
    ({ app_id }) =>
      run("workspace:read", () => ide.state(actor, app_id), {
        summary: (result) => `Workspace status: ${result.workspace.status}`,
      }),
  );

  server.registerTool(
    "workspace.ensure",
    {
      description:
        "Convergently hydrate the development workspace, install locked dependencies as needed, start the dev server, and return its live preview. Safe to retry the same ensure intent.",
      inputSchema: WorkspaceEnsureInputSchema,
      outputSchema: WorkspaceEnsureResultSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    ({ app_id }) =>
      run("workspace:write", () => ide.ensure(actor, app_id), {
        summary: (result) =>
          `Workspace ready. Preview URL: ${result.preview_url}`,
      }),
  );

  server.registerTool(
    "workspace.read",
    {
      description:
        "Read a bounded UTF-8 text slice from the development checkout. Safe to retry.",
      inputSchema: WorkspaceReadInputSchema,
      outputSchema: WorkspaceTextSliceSchema,
      annotations: readOnlyAnnotations(),
    },
    ({ app_id, path, start_line, end_line, limit }) =>
      run(
        "workspace:read",
        () =>
          ide.readText(actor, app_id, path, {
            start_line,
            end_line,
            limit,
          }),
        {
          summary: (result) =>
            `Read ${result.path} (lines ${result.start_line}-${result.end_line} of ${result.total_lines})${result.truncated ? " [truncated]" : ""}:\n${result.content}`,
        },
      ),
  );

  server.registerTool(
    "workspace.write",
    {
      description:
        "Replace one UTF-8 file with the supplied desired content. Safe to retry when the same content is still intended.",
      inputSchema: WorkspaceWriteInputSchema,
      outputSchema: WorkspaceWriteResultSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    ({ app_id, path, content }) =>
      run(
        "workspace:write",
        async () => {
          await ide.writeFile(
            actor,
            app_id,
            path,
            new TextEncoder().encode(content),
          );
          return { path, written: true as const };
        },
        {
          summary: (result) => `Wrote ${result.path}`,
        },
      ),
  );

  server.registerTool(
    "workspace.list",
    {
      description:
        "List files in the development checkout. The workspace may be hydrated internally if required. Safe to retry.",
      inputSchema: WorkspaceListInputSchema,
      outputSchema: WorkspaceListResultSchema,
      annotations: readOnlyAnnotations(),
    },
    ({ app_id, path }) =>
      run(
        "workspace:read",
        async () => ({
          files: await ide.listFiles(actor, app_id, path),
        }),
        {
          summary: (result) => `Listed ${result.files.length} file(s)`,
        },
      ),
  );

  server.registerTool(
    "workspace.exec",
    {
      description:
        "Run argv in the development checkout. This is not exactly-once: if execution_outcome is unknown, inspect workspace/process state before retrying a side-effectful command.",
      inputSchema: WorkspaceExecInputSchema,
      outputSchema: WorkspaceExecResultSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: true,
      },
    },
    ({ app_id, argv }) =>
      run(
        "workspace:exec",
        () => ide.exec(actor, app_id, argv as [string, ...string[]]),
        {
          summary: (result) =>
            `Command exited with code ${result.exit_code}.${result.stdout ? `\n${result.stdout}` : ""}${result.stderr ? `\n${result.stderr}` : ""}`,
        },
      ),
  );

  server.registerTool(
    "workspace.logs",
    {
      description:
        "Observe bounded development-process stdout/stderr without waking compute. Safe to retry.",
      inputSchema: WorkspaceLogsInputSchema,
      outputSchema: WorkspaceLogsResultSchema,
      annotations: readOnlyAnnotations(),
    },
    ({ app_id }) =>
      run(
        "workspace:read",
        async () => {
          const { process_id: _processId, ...logs } = await ide.logs(
            actor,
            app_id,
          );
          return logs;
        },
        {
          summary: (result) =>
            `Process logs (${result.status}):\n${result.stdout || result.stderr || "(no output)"}`,
        },
      ),
  );

  server.registerTool(
    "workspace.processes",
    {
      description:
        "Observe development processes without waking compute. Provider/runtime process identifiers are intentionally omitted. Safe to retry.",
      inputSchema: WorkspaceProcessesInputSchema,
      outputSchema: WorkspaceProcessesResultSchema,
      annotations: readOnlyAnnotations(),
    },
    ({ app_id }) =>
      run(
        "workspace:read",
        async () => ({
          processes: (await ide.processes(actor, app_id)).map(
            ({ state, command, cwd }) => ({ state, command, cwd }),
          ),
        }),
        {
          summary: (result) =>
            `${result.processes.length} process(es) running.`,
        },
      ),
  );

  server.registerTool(
    "workspace.checkpoint",
    {
      description:
        "Persist the current development checkout to the durable development branch. Repeating on an unchanged tree has no additional semantic effect.",
      inputSchema: WorkspaceCheckpointInputSchema,
      outputSchema: WorkspaceCheckpointResultSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    ({ app_id, message }) =>
      run(
        "workspace:write",
        async () => {
          await ide.checkpoint(actor, app_id, message);
          return { checkpointed: true as const };
        },
        {
          summary: () => "Checkpointed workspace to development branch.",
        },
      ),
  );

  return server;
}

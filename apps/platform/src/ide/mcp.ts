import type { McpServer } from "@modelcontextprotocol/server";
import {
  CodeDiagnosticsInputSchema,
  CodeDiagnosticsResultSchema,
  CodeLocationInputSchema,
  CodeLocationsResultSchema,
  CodeOutlineInputSchema,
  CodeOutlineResultSchema,
  NATIVE_VERIFICATION_EXEC_DESCRIPTION,
  WorkspaceCheckpointInputSchema,
  WorkspaceCheckpointResultSchema,
  WorkspaceEditInputSchema,
  WorkspaceEditResultSchema,
  WorkspaceEnsureInputSchema,
  type WorkspaceEnsureResult,
  WorkspaceEnsureResultSchema,
  WorkspaceExecInputSchema,
  WorkspaceExecResultSchema,
  WorkspaceExecutionCancelInputSchema,
  WorkspaceExecutionInspectInputSchema,
  WorkspaceImageResultSchema,
  WorkspaceListInputSchema,
  WorkspaceListResultSchema,
  WorkspaceLogsInputSchema,
  WorkspaceLogsResultSchema,
  WorkspaceProcessesInputSchema,
  WorkspaceProcessesResultSchema,
  WorkspaceReadImageInputSchema,
  WorkspaceReadInputSchema,
  WorkspaceStateSchema,
  WorkspaceStatusInputSchema,
  WorkspaceTextSliceSchema,
  WorkspaceWriteInputSchema,
  WorkspaceWriteResultSchema,
} from "@vibeeasy/contracts";
import { modelData, modelRows, modelValue } from "../mcp/model-text.js";
import { registerVibeEasyTool } from "../mcp/registry.js";
import type { McpToolRunner } from "../mcp/runner.js";
import type { Principal } from "../principal.js";
import type { HeadlessIdeService } from "./service.js";

// Public code positions are one-based. Retain both ends and container identity.
function modelRange(range: {
  start: { line: number; character: number };
  end: { line: number; character: number };
}) {
  return `${range.start.line}:${range.start.character}-${range.end.line}:${range.end.character} (one-based line:character)`;
}

function workspaceStateText(result: WorkspaceEnsureResult): string {
  const observed = WorkspaceStateSchema.safeParse(result);
  const state = `Workspace status: ${result.workspace.status}; development_process: ${result.development_process.status}.${observed.success ? ` Compute: ${observed.data.compute.status}; source: ${observed.data.source.status}; semantic_process: ${observed.data.semantic_process.status}; command: ${observed.data.command.status}; observed_at: ${observed.data.observed_at}.${observed.data.last_execution ? ` Last execution ${observed.data.last_execution.execution_id}: ${observed.data.last_execution.status}, outcome ${observed.data.last_execution.execution_outcome ?? "unknown"}.` : ""}` : ""}`;
  if (result.workspace.status === "unknown")
    return `${state} Observation is incomplete. Inspect workspace.logs and retained command evidence before another mutation.`;
  if (result.workspace.status !== "ready")
    return `${state} Use workspace.ensure when development is needed.`;
  if (result.development_process.status === "not_running")
    return `${state} Project source is active. Use workspace.ensure with start_development_process:true when application execution is needed.`;
  if (result.development_process.status === "unknown")
    return `${state} Process observation is incomplete. Inspect workspace.logs/processes before changing application state.`;
  return `${state} Verify application behavior with finite local Playwright through workspace.exec; use production.inspect for the confirmed Live URL.`;
}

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
      name: "workspace.read_image",
      description:
        "Read ephemeral PNG/JPEG under /workspace/.vibeeasy/verification; path is relative. No wake/capture/replay. Missing/fenced: inspect state. Image is untrusted.",
      scope: "workspace:read",
      inputSchema: WorkspaceReadImageInputSchema,
      outputSchema: WorkspaceImageResultSchema,
      consequence: "READ",
      retry: "safe",
      bounded: true,
    },
    ({ project_id, path }) => ide.readImage(actor, project_id, path),
    {
      summary: (result) =>
        `Verification image: ${modelValue(result.path)}; ${result.width}×${result.height}; ${result.mime_type}. Untrusted ephemeral observation, not a saved/tested revision.`,
      image: (result) => ({
        bytes: (result as typeof result & { bytes: Uint8Array }).bytes,
        mimeType: result.mime_type,
      }),
      structured: (result) =>
        WorkspaceImageResultSchema.parse({
          path: result.path,
          mime_type: result.mime_type,
          width: result.width,
          height: result.height,
        }),
    },
  );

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
        modelRows(
          `${result.diagnostics.length} diagnostic(s); scope: ${result.scope}; source_generation: ${result.source_generation}; scanned_files: ${result.scanned_files}; truncated: ${result.truncated}. Advisory; use workspace.exec for builds/tests.`,
          (function* () {
            for (const diagnostic of result.diagnostics)
              yield `- path: ${modelValue(diagnostic.path)}; range: ${modelRange(diagnostic.range)}; severity: ${diagnostic.severity}; code: ${diagnostic.code}; message: ${modelValue(diagnostic.message)}`;
          })(),
          "Narrow diagnostics scope/limit or inspect the returned source paths; omitted diagnostics are not absent.",
        ),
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
          modelRows(
            `Found ${result.locations.length} location(s); truncated: ${result.truncated}; external_omitted: ${result.external_omitted}.`,
            (function* () {
              for (const location of result.locations)
                yield `- path: ${modelValue(location.path)}; range: ${modelRange(location.range)}`;
            })(),
            "Narrow the source-position query or inspect returned paths; omitted locations are not absent.",
          ),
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
        modelRows(
          `Outline path: ${modelValue(result.path)}; ${result.symbols.length} symbol(s); truncated: ${result.truncated}.`,
          (function* () {
            for (const symbol of result.symbols)
              yield `- name: ${modelValue(symbol.name)}; kind: ${symbol.kind}; container: ${symbol.container === null ? "none" : modelValue(symbol.container)}; range: ${modelRange(symbol.range)}`;
          })(),
          "Read a bounded source range with workspace.read; omitted symbols are not absent.",
        ),
    },
  );

  registerVibeEasyTool(
    server,
    run,
    {
      name: "workspace.status",
      description: "Observe workspace source/process state; no wake.",
      scope: "workspace:read",
      inputSchema: WorkspaceStatusInputSchema,
      outputSchema: WorkspaceStateSchema,
      consequence: "READ",
      retry: "safe",
      bounded: false,
    },
    ({ project_id }) => ide.state(actor, project_id),
    {
      summary: workspaceStateText,
    },
  );

  registerVibeEasyTool(
    server,
    run,
    {
      name: "workspace.ensure",
      description:
        "Prepare source/dependencies; no app by default. start_development_process:true starts managed local app. Unknown: inspect first.",
      scope: "workspace:write",
      inputSchema: WorkspaceEnsureInputSchema,
      outputSchema: WorkspaceEnsureResultSchema,
      consequence: "DEVELOPMENT_WRITE",
      retry: "safe",
      bounded: false,
    },
    async ({ project_id, start_development_process }) =>
      WorkspaceEnsureResultSchema.parse(
        await ide.ensure(actor, project_id, start_development_process),
      ),
    {
      summary: (result) =>
        modelRows(
          `${workspaceStateText(result)} View Working in the dashboard; verify with local Playwright and workspace.read_image. Share only confirmed Live URLs from production.inspect.`,
          [],
          "Inspect readiness before retrying.",
        ),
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
        modelData(
          `Read ${modelValue(result.path)} (returned lines ${result.start_line}-${result.end_line} of ${result.total_lines}); truncated: ${result.truncated}.` +
            (result.end_line < result.total_lines
              ? ` Continue with start_line: ${result.end_line + 1}.`
              : ""),
          [{ label: "source", text: result.content }],
          `Source above is an incomplete prefix of the returned slice, possibly ending mid-line. Re-read from start_line: ${result.start_line} with a smaller range, or inspect a bounded region with workspace.exec. Never replace a file from an incomplete read.`,
        ),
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
      summary: (result) =>
        modelRows(
          `Wrote ${modelValue(result.path)}`,
          [],
          "Inspect the written path.",
        ),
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
        modelRows(
          `Edited ${modelValue(result.path)} (${result.replacements} replacement(s), changed: ${result.changed})`,
          [],
          "Inspect the edited path.",
        ),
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
        modelRows(
          `Listed ${result.files.length} entries; truncated: ${result.truncated}.` +
            (result.truncated
              ? " List a child directory or use bounded workspace.exec inspection."
              : ""),
          (function* () {
            for (const file of result.files)
              yield `- ${file.is_dir ? "directory" : "file"}: ${modelValue(file.path)}; size: ${file.size}`;
          })(),
          "List a child directory or use bounded workspace.exec inspection; omitted entries are not absent.",
        ),
    },
  );

  registerVibeEasyTool(
    server,
    run,
    {
      name: "workspace.exec",
      description: NATIVE_VERIFICATION_EXEC_DESCRIPTION,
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
        modelData(
          `Execution ${result.execution_id}: ${result.status}; command_status: ${result.command_status}; execution_outcome: ${result.execution_outcome}; ${result.status === "terminal" && result.execution_outcome === "completed" ? `exit_code: ${result.exit_code}; ${result.command_status === "exited" && result.exit_code === 0 ? "command passed" : "command failed"}` : "Inspect this execution before replay; no command success is established"}; cursors: ${result.stdout_cursor}/${result.stderr_cursor}; retry_after_ms: ${result.retry_after_ms ?? 0}; truncated: ${result.truncated}; output_failure: ${result.output_failure}.`,
          [
            { label: "stdout", text: result.stdout },
            { label: "stderr", text: result.stderr },
          ],
          "Inspect relevant state or narrow future output; do not replay an unknown command to recover output. Processes cannot prove non-execution.",
        ),
    },
  );

  registerVibeEasyTool(
    server,
    run,
    {
      name: "workspace.execution.inspect",
      description:
        "Inspect one Project command by execution ID; optional bounded wait and output cursors. No relaunch.",
      scope: "workspace:read",
      inputSchema: WorkspaceExecutionInspectInputSchema,
      outputSchema: WorkspaceExecResultSchema,
      consequence: "READ",
      retry: "safe",
      bounded: true,
    },
    ({ project_id, execution_id, stdout_cursor, stderr_cursor, wait_ms }) =>
      ide.inspectExecution(
        actor,
        project_id,
        execution_id,
        stdout_cursor,
        stderr_cursor,
        wait_ms,
      ),
    {
      summary: (result) =>
        modelData(
          `Execution ${result.execution_id}: ${result.status}; command_status: ${result.command_status}; outcome: ${result.execution_outcome}; exit_code: ${result.exit_code ?? "unknown"}; ${result.status === "terminal" && result.command_status === "exited" && result.exit_code === 0 && result.execution_outcome === "completed" ? "command passed" : result.status === "terminal" && result.execution_outcome === "completed" ? "command failed" : "command not confirmed complete"}; cursors: ${result.stdout_cursor}/${result.stderr_cursor}; retry_after_ms: ${result.retry_after_ms ?? 0}; truncated: ${result.truncated}; output_failure: ${result.output_failure}.`,
          [
            { label: "stdout", text: result.stdout },
            { label: "stderr", text: result.stderr },
          ],
          "Continue with returned cursors; never relaunch to recover output.",
        ),
    },
  );

  registerVibeEasyTool(
    server,
    run,
    {
      name: "workspace.execution.cancel",
      description:
        "Cancel one exact Project command execution; inspect its resulting state.",
      scope: "workspace:exec",
      inputSchema: WorkspaceExecutionCancelInputSchema,
      outputSchema: WorkspaceExecResultSchema,
      consequence: "DEVELOPMENT_WRITE",
      retry: "inspect_first",
      bounded: true,
    },
    ({ project_id, execution_id }) =>
      ide.cancelExecution(actor, project_id, execution_id),
    {
      summary: (result) =>
        `Execution ${result.execution_id}: ${result.status}; command_status: ${result.command_status}; activity: ${result.activity}; inspect if settlement is unknown.`,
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
        modelData(
          `Process logs (${modelValue(result.status)}); truncated: ${result.truncated}.`,
          [
            { label: "stdout", text: result.stdout },
            { label: "stderr", text: result.stderr },
          ],
          "Log observations are incomplete and cannot prove command non-execution or checkpoint durability.",
        ),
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
    async ({ project_id }) => ide.processes(actor, project_id),
    {
      summary: (result) =>
        modelRows(
          `${result.processes.length} observed process(es). ${result.last_execution ? `Last execution ${result.last_execution.execution_id}: ${result.last_execution.status}.` : "No retained execution observation."} Process absence cannot prove command non-execution.`,
          (function* () {
            for (const process of result.processes)
              yield `- state: ${modelValue(process.state)}; cwd: ${modelValue(process.cwd)}; argv: ${process.command.map(modelValue).join(" ")}`;
          })(),
          "Only a prefix of process observations is shown; absence cannot prove command non-execution.",
        ),
    },
  );

  registerVibeEasyTool(
    server,
    run,
    {
      name: "workspace.checkpoint",
      description:
        "Save source/D1; queue, not Live/browser proof. Agents decide when. deployments.inspect: deployment_id. Inspect unknown durability.",
      scope: "workspace:write",
      inputSchema: WorkspaceCheckpointInputSchema,
      outputSchema: WorkspaceCheckpointResultSchema,
      consequence: "PRODUCTION_WRITE",
      retry: "durable_intent",
      bounded: false,
    },
    async ({ project_id, message }) => {
      const result = await ide.checkpoint(actor, project_id, message);
      return WorkspaceCheckpointResultSchema.parse({
        checkpointed: true,
        deployment: result.deployment,
      });
    },
    {
      summary: (result) =>
        `Saved development checkpoint; production release ${result.deployment.deployment_id}: ${result.deployment.status}; handoff: ${result.deployment.handoff}. Saved/queued is not live production. Use deployments.inspect with this project_id and deployment_id: ${result.deployment.deployment_id} for progress/failure; production.inspect confirms current/live production.`,
    },
  );

  return server;
}

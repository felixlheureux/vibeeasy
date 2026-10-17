import type { Client } from "@modelcontextprotocol/client";
import {
  EnableProjectDatabaseInputSchema,
  InspectDeploymentInputSchema,
  InspectProductionInputSchema,
  InspectProjectInputSchema,
  ListDeploymentsInputSchema,
  ListProjectsInputSchema,
  PublicErrorSchema,
  SearchProjectsInputSchema,
  WorkspaceCheckpointInputSchema,
  WorkspaceEditInputSchema,
  WorkspaceEnsureInputSchema,
  WorkspaceExecInputSchema,
  WorkspaceExecutionCancelInputSchema,
  WorkspaceExecutionInspectInputSchema,
  WorkspaceListInputSchema,
  WorkspaceLogsInputSchema,
  WorkspaceProcessesInputSchema,
  WorkspaceReadImageInputSchema,
  WorkspaceReadInputSchema,
  WorkspaceStatusInputSchema,
  WorkspaceWriteInputSchema,
} from "@vibeeasy/contracts";
import type { z } from "zod";
import type { MetricCollector } from "./metrics.js";
import type { AxToolCallRecord } from "./types.js";

const TOOL_INPUT_SCHEMAS: Record<string, z.ZodType> = {
  "production.inspect": InspectProductionInputSchema,
  "deployments.inspect": InspectDeploymentInputSchema,
  "deployments.retry": InspectDeploymentInputSchema,
  "deployments.cancel": InspectDeploymentInputSchema,
  "deployments.list": ListDeploymentsInputSchema,
  "projects.list": ListProjectsInputSchema,
  "projects.search": SearchProjectsInputSchema,
  "projects.inspect": InspectProjectInputSchema,
  "projects.database.enable": EnableProjectDatabaseInputSchema,
  "workspace.status": WorkspaceStatusInputSchema,
  "workspace.ensure": WorkspaceEnsureInputSchema,
  "workspace.read": WorkspaceReadInputSchema,
  "workspace.read_image": WorkspaceReadImageInputSchema,
  "workspace.write": WorkspaceWriteInputSchema,
  "workspace.edit": WorkspaceEditInputSchema,
  "workspace.list": WorkspaceListInputSchema,
  "workspace.exec": WorkspaceExecInputSchema,
  "workspace.execution.inspect": WorkspaceExecutionInspectInputSchema,
  "workspace.execution.cancel": WorkspaceExecutionCancelInputSchema,
  "workspace.logs": WorkspaceLogsInputSchema,
  "workspace.processes": WorkspaceProcessesInputSchema,
  "workspace.checkpoint": WorkspaceCheckpointInputSchema,
};

export interface ScriptedToolResult {
  readonly content: Array<{
    type: string;
    text?: string;
    [key: string]: unknown;
  }>;
  readonly structuredContent?: Record<string, unknown>;
  readonly isError?: boolean;
}

export class ScriptedAxAgent {
  constructor(
    private readonly client: Client,
    private readonly metrics: MetricCollector,
  ) {}

  async listTools() {
    return await this.client.listTools();
  }

  async callTool(
    name: string,
    args: Record<string, unknown>,
  ): Promise<ScriptedToolResult> {
    const startTime = Date.now();
    const requestBytes = new TextEncoder().encode(
      JSON.stringify(args),
    ).byteLength;

    // Check argument validity against known schema
    const schema = TOOL_INPUT_SCHEMAS[name];
    let isValidArgument = true;
    let validationErrors: string[] | undefined;

    if (schema) {
      const parsed = schema.safeParse(args);
      isValidArgument = parsed.success;
      if (!parsed.success) {
        validationErrors = parsed.error.issues.map((i) => i.message);
      }
    }

    // Check retry safety compliance
    this.metrics.checkRetrySafety(name);

    let rawResult: unknown;
    let responseBytes = 0;
    let isError = false;
    let errorCode: string | undefined;
    let isConflict = false;

    try {
      rawResult = await this.client.callTool({
        name,
        arguments: args,
      });

      responseBytes = new TextEncoder().encode(
        JSON.stringify(rawResult ?? {}),
      ).byteLength;

      const callResult = rawResult as ScriptedToolResult;
      isError = Boolean(callResult.isError);

      // Check for conflict errors in response text or structured content
      const textContent =
        callResult.content
          ?.filter((c) => c.type === "text" && typeof c.text === "string")
          .map((c) => c.text)
          .join(" ") ?? "";

      const structured = callResult.structuredContent;

      if (
        textContent.includes("edit.context_not_found") ||
        (structured && structured.type === "edit.context_not_found")
      ) {
        isConflict = true;
        errorCode = "edit.context_not_found";
      } else if (
        textContent.includes("edit.context_ambiguous") ||
        (structured && structured.type === "edit.context_ambiguous")
      ) {
        isConflict = true;
        errorCode = "edit.context_ambiguous";
      } else if (isError) {
        // Canonical errors are supplied as model-visible JSON, including on
        // content-only hosts. Preserve their code in the baseline taxonomy.
        let modelError: unknown;
        try {
          modelError = JSON.parse(textContent);
        } catch {
          modelError = undefined;
        }
        const parsed = PublicErrorSchema.safeParse(modelError);
        errorCode = parsed.success ? parsed.data.code : "unknown_error";
      }
    } catch (error) {
      isError = true;
      const errorMsg = error instanceof Error ? error.message : String(error);
      responseBytes = new TextEncoder().encode(
        JSON.stringify({ error: errorMsg }),
      ).byteLength;
      errorCode = "transport_error";
      rawResult = {
        content: [{ type: "text", text: errorMsg }],
        isError: true,
      };
    }

    const durationMs = Date.now() - startTime;

    const record: AxToolCallRecord = {
      tool: name,
      arguments: args,
      isValidArgument,
      ...(validationErrors ? { validationErrors } : {}),
      requestBytes,
      responseBytes,
      totalBytes: requestBytes + responseBytes,
      isError,
      ...(errorCode ? { errorCode } : {}),
      isConflict,
      durationMs,
    };

    this.metrics.recordToolCall(record);

    return rawResult as ScriptedToolResult;
  }
}

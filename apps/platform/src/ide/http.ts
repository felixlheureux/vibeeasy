import {
  CodeLocationInputSchema,
  CodeOutlineInputSchema,
  MAX_FILE_BYTES,
  WorkspaceCheckpointInputSchema,
  WorkspaceCheckpointResultSchema,
  WorkspaceEditInputSchema,
  WorkspaceEnsureInputSchema,
  WorkspaceEnsureResultSchema,
  WorkspaceExecInputSchema,
  WorkspaceExecResultSchema,
  WorkspaceExecutionCancelInputSchema,
  WorkspaceExecutionInspectInputSchema,
  WorkspaceListInputSchema,
  WorkspaceReadImageInputSchema,
  WorkspaceReadInputSchema,
} from "@vibeeasy/contracts";
import { Hono } from "hono";
import { VibeEasyError } from "../errors.js";
import type { AppBindings, AppContext } from "../http/context.js";
import type { Principal } from "../principal.js";
import type { HeadlessIdeService } from "./service.js";

function validationFailed(): never {
  throw new VibeEasyError("request.validation_failed");
}

function filePath(c: AppContext): string {
  return c.req.query("path") || validationFailed();
}

async function boundedBody(request: Request): Promise<Uint8Array> {
  const length = request.headers.get("Content-Length");
  if (length && Number(length) > MAX_FILE_BYTES) validationFailed();
  if (!request.body) return new Uint8Array(0);

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_FILE_BYTES) validationFailed();
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }

  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

async function boundedJson(
  request: Request,
  empty: unknown = null,
): Promise<unknown> {
  const bytes = await boundedBody(request);
  if (!bytes.byteLength) return empty;
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    validationFailed();
  }
}

export function createIdeHttp(
  withIde: <T>(
    c: AppContext,
    action: (service: HeadlessIdeService, principal: Principal) => Promise<T>,
  ) => Promise<T>,
) {
  const app = new Hono<AppBindings>();

  for (const kind of ["definition", "references"] as const) {
    app.get(`/:projectId/code/${kind}`, async (c) => {
      const parsed = CodeLocationInputSchema.safeParse({
        project_id: c.req.param("projectId"),
        path: c.req.query("path"),
        line: Number(c.req.query("line")),
        character: Number(c.req.query("character")),
      });
      if (!parsed.success) validationFailed();
      const result = await withIde(c, (service, actor) =>
        service[kind](
          actor,
          parsed.data.project_id,
          parsed.data.path,
          parsed.data.line,
          parsed.data.character,
        ),
      );
      return c.json(result);
    });
  }

  app.get("/:projectId/code/outline", async (c) => {
    const parsed = CodeOutlineInputSchema.safeParse({
      project_id: c.req.param("projectId"),
      path: c.req.query("path"),
    });
    if (!parsed.success) validationFailed();
    const result = await withIde(c, (service, actor) =>
      service.outline(actor, parsed.data.project_id, parsed.data.path),
    );
    return c.json(result);
  });

  app.post(
    "/:projectId/workspace/executions/:executionId/inspect",
    async (c) => {
      const body = await boundedJson(c.req.raw, {});
      const parsed = WorkspaceExecutionInspectInputSchema.safeParse(
        typeof body === "object" && body !== null && !Array.isArray(body)
          ? {
              ...body,
              project_id: c.req.param("projectId"),
              execution_id: c.req.param("executionId"),
            }
          : null,
      );
      if (!parsed.success) validationFailed();
      const result = await withIde(c, (service, actor) =>
        service.inspectExecution(
          actor,
          parsed.data.project_id,
          parsed.data.execution_id,
          parsed.data.stdout_cursor,
          parsed.data.stderr_cursor,
          parsed.data.wait_ms,
          c.req.raw.signal,
        ),
      );
      return c.json(WorkspaceExecResultSchema.parse(result));
    },
  );

  app.post(
    "/:projectId/workspace/executions/:executionId/cancel",
    async (c) => {
      const body = await boundedJson(c.req.raw, {});
      const parsed = WorkspaceExecutionCancelInputSchema.safeParse(
        typeof body === "object" && body !== null && !Array.isArray(body)
          ? {
              ...body,
              project_id: c.req.param("projectId"),
              execution_id: c.req.param("executionId"),
            }
          : null,
      );
      if (!parsed.success) validationFailed();
      const result = await withIde(c, (service, actor) =>
        service.cancelExecution(
          actor,
          parsed.data.project_id,
          parsed.data.execution_id,
        ),
      );
      return c.json(WorkspaceExecResultSchema.parse(result));
    },
  );

  app.get("/:projectId/workspace", async (c) => {
    const result = await withIde(c, (service, actor) =>
      service.state(actor, c.req.param("projectId")),
    );
    return c.json(result);
  });

  app.post("/:projectId/workspace/ensure", async (c) => {
    if (!c.req.header("Idempotency-Key")) validationFailed();
    const bytes = await boundedBody(c.req.raw);
    let body: unknown = {};
    if (bytes.byteLength) {
      try {
        body = JSON.parse(new TextDecoder().decode(bytes));
      } catch {
        validationFailed();
      }
    }
    const parsed = WorkspaceEnsureInputSchema.safeParse(
      typeof body === "object" && body !== null && !Array.isArray(body)
        ? { ...body, project_id: c.req.param("projectId") }
        : null,
    );
    if (!parsed.success) validationFailed();
    const result = await withIde(c, (service, actor) =>
      service.ensure(
        actor,
        parsed.data.project_id,
        parsed.data.start_development_process,
      ),
    );
    return c.json(WorkspaceEnsureResultSchema.parse(result));
  });

  app.post("/:projectId/workspace/exec", async (c) => {
    const body = await boundedJson(c.req.raw);
    const parsed = WorkspaceExecInputSchema.safeParse(
      typeof body === "object" && body !== null && !Array.isArray(body)
        ? { ...body, project_id: c.req.param("projectId") }
        : null,
    );
    if (!parsed.success) validationFailed();

    const result = await withIde(c, (service, actor) =>
      service.exec(
        actor,
        parsed.data.project_id,
        parsed.data.argv as [string, ...string[]],
      ),
    );
    return c.json(WorkspaceExecResultSchema.parse(result));
  });

  app.post("/:projectId/workspace/checkpoint", async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    const parsed = WorkspaceCheckpointInputSchema.safeParse(
      typeof body === "object" && body !== null && !Array.isArray(body)
        ? { ...body, project_id: c.req.param("projectId") }
        : body === null
          ? { project_id: c.req.param("projectId") }
          : null,
    );
    if (!parsed.success) validationFailed();

    const result = await withIde(c, (service, actor) =>
      service.checkpoint(actor, parsed.data.project_id, parsed.data.message),
    );
    return c.json(
      WorkspaceCheckpointResultSchema.parse({
        checkpointed: true,
        deployment: result.deployment,
      }),
    );
  });

  app.get("/:projectId/workspace/read_image", async (c) => {
    const parsed = WorkspaceReadImageInputSchema.safeParse({
      project_id: c.req.param("projectId"),
      path: c.req.query("path"),
    });
    if (!parsed.success) validationFailed();
    const result = await withIde(c, (service, actor) =>
      service.readImage(actor, parsed.data.project_id, parsed.data.path),
    );
    return new Response(new Uint8Array(result.bytes).buffer, {
      headers: {
        "Content-Type": result.mime_type,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Image-Width": String(result.width),
        "X-Image-Height": String(result.height),
      },
    });
  });

  app.get("/:projectId/workspace/files", async (c) => {
    const path = filePath(c);
    const acceptHeader = c.req.header("Accept") ?? "";
    const startLineQuery = c.req.query("start_line");
    const endLineQuery = c.req.query("end_line");
    const limitQuery = c.req.query("limit");

    // If client requested JSON slice or specified line bounds:
    if (
      acceptHeader.includes("application/json") ||
      startLineQuery !== undefined ||
      endLineQuery !== undefined ||
      limitQuery !== undefined
    ) {
      const parsed = WorkspaceReadInputSchema.safeParse({
        project_id: c.req.param("projectId"),
        path,
        start_line: startLineQuery ? Number(startLineQuery) : undefined,
        end_line: endLineQuery ? Number(endLineQuery) : undefined,
        limit: limitQuery ? Number(limitQuery) : undefined,
      });
      if (!parsed.success) validationFailed();

      const slice = await withIde(c, (service, actor) =>
        service.readText(actor, parsed.data.project_id, parsed.data.path, {
          start_line: parsed.data.start_line,
          end_line: parsed.data.end_line,
          limit: parsed.data.limit,
        }),
      );
      return c.json(slice);
    }

    const bytes = await withIde(c, (service, actor) =>
      service.readFile(actor, c.req.param("projectId"), path),
    );
    if (bytes.byteLength > MAX_FILE_BYTES) validationFailed();

    return new Response(new Uint8Array(bytes).buffer, {
      headers: { "Content-Type": "application/octet-stream" },
    });
  });

  app.put("/:projectId/workspace/files", async (c) => {
    const path = filePath(c);
    const bytes = await boundedBody(c.req.raw);
    await withIde(c, (service, actor) =>
      service.writeFile(actor, c.req.param("projectId"), path, bytes),
    );
    return c.body(null, 204);
  });

  app.patch("/:projectId/workspace/files", async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    const parsed = WorkspaceEditInputSchema.safeParse(
      typeof body === "object" && body !== null && !Array.isArray(body)
        ? { ...body, project_id: c.req.param("projectId") }
        : null,
    );
    if (!parsed.success) validationFailed();

    const result = await withIde(c, (service, actor) =>
      service.editFile(actor, parsed.data.project_id, {
        path: parsed.data.path,
        old_text: parsed.data.old_text,
        new_text: parsed.data.new_text,
        replace_all: parsed.data.replace_all,
      }),
    );
    return c.json(result);
  });

  app.get("/:projectId/workspace/files/list", async (c) => {
    const parsed = WorkspaceListInputSchema.safeParse({
      project_id: c.req.param("projectId"),
      path: c.req.query("path"),
    });
    if (!parsed.success) validationFailed();
    const files = await withIde(c, (service, actor) =>
      service.listFiles(actor, parsed.data.project_id, parsed.data.path),
    );
    return c.json(files);
  });

  app.get("/:projectId/workspace/logs", async (c) => {
    const logs = await withIde(c, (service, actor) =>
      service.logs(actor, c.req.param("projectId")),
    );
    return c.json(logs);
  });

  app.get("/:projectId/workspace/processes", async (c) => {
    const processes = await withIde(c, (service, actor) =>
      service.processes(actor, c.req.param("projectId")),
    );
    return c.json(processes);
  });

  return app;
}

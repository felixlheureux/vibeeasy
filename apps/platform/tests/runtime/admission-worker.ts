import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import type { Env } from "../../src/env.js";
import { withProjectLease } from "../../src/ide/coordinator-client.js";
import { ProjectCoordinator as ProductionCoordinator } from "../../src/sandbox/coordinator.js";
import type { LeaseState } from "../../src/sandbox/coordinator-lease.js";

export class ProjectCoordinator extends ProductionCoordinator {
  async inspectQueue(): Promise<LeaseState | undefined> {
    return this.ctx.storage.get<LeaseState>("lease-queue");
  }
}

/** Test-only transport around production admission and durable coordination. */
export default {
  async fetch(
    request: Request,
    env: Env & {
      PROJECT_COORDINATOR: DurableObjectNamespace<ProjectCoordinator>;
    },
    _ctx: ExecutionContext,
  ): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/__test/state") {
      const stub = env.PROJECT_COORDINATOR.getByName(
        url.searchParams.get("id") ?? "",
      );
      return Response.json({
        ...(await stub.inspectQueue()),
      });
    }
    if (url.pathname === "/__test/holder") {
      const stub = env.PROJECT_COORDINATOR.getByName(
        url.searchParams.get("id") ?? "",
      );
      return Response.json(
        await stub.acquire(
          crypto.randomUUID(),
          0,
          Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
        ),
      );
    }
    if (url.pathname === "/__test/release") {
      const stub = env.PROJECT_COORDINATOR.getByName(
        url.searchParams.get("id") ?? "",
      );
      return Response.json(
        await stub.release(url.searchParams.get("token") ?? ""),
      );
    }
    if (url.pathname !== "/__test/admission")
      return new Response("Not Found", { status: 404 });
    const id = url.searchParams.get("id");
    if (!id) return new Response("Missing fixture identity", { status: 400 });
    const action = () =>
      withProjectLease(
        env.PROJECT_COORDINATOR,
        id,
        async (lease) => {
          await lease.advance();
          return "executed";
        },
        DEFAULT_RUNTIME_CONFIG.coordinator,
        request.signal,
        (pending) => _ctx.waitUntil(pending),
      );
    if (url.searchParams.get("transport") === "mcp") {
      const handler = createMcpHandler(
        () => {
          const server = new McpServer({
            name: "admission-fixture",
            version: "1",
          });
          server.registerTool("fixture.wait", {}, async () => ({
            content: [{ type: "text", text: await action() }],
          }));
          return server;
        },
        { legacy: "stateless" },
      );
      return handler.fetch(request);
    }
    try {
      return new Response(await action());
    } catch {
      return new Response("Admission stopped", { status: 503 });
    }
  },
};

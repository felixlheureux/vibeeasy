import { DurableObject } from "cloudflare:workers";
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
  async inspectEffects(): Promise<unknown> {
    return (await this.ctx.storage.get("admitted-effects")) ?? {};
  }
}

type SettlementEnv = Env & {
  SETTLEMENT_RUNNER: DurableObjectNamespace<SettlementRunner>;
  SETTLEMENT_RECEIVER: DurableObjectNamespace<SettlementReceiver>;
};

/** Controlled provider seam: the timer is a stuck-fixture bound, not readiness. */
export class SettlementReceiver extends DurableObject<SettlementEnv> {
  private complete?: (unknown: boolean) => void;

  async work(): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const pending = new Promise<void>((resolve, reject) => {
      this.complete = (unknown) => {
        if (unknown) reject(new Error("fixture_provider_outcome_unknown"));
        else resolve();
      };
      timer = setTimeout(
        () => reject(new Error("fixture_barrier_expired")),
        4000,
      );
    });
    try {
      await this.ctx.storage.put("pending", true);
      await pending;
    } finally {
      clearTimeout(timer);
      this.complete = undefined;
      await this.ctx.storage.put("pending", false);
    }
  }

  async finish(unknown: boolean): Promise<boolean> {
    if (!this.complete) return false;
    this.complete(unknown);
    return true;
  }

  async pending(): Promise<boolean> {
    return (await this.ctx.storage.get<boolean>("pending")) ?? false;
  }
}

/** Holds actual DO-to-DO I/O across disconnect, using production lease semantics. */
export class SettlementRunner extends DurableObject<SettlementEnv> {
  async run(mode: string): Promise<void> {
    const id = this.ctx.id.name;
    if (!id) throw new Error("Fixture identity missing");
    try {
      await withProjectLease(
        this.env.PROJECT_COORDINATOR,
        id,
        async (lease) => {
          await lease.effect("durable", () =>
            this.env.SETTLEMENT_RECEIVER.getByName(id).work(),
          );
          if (mode === "failed") throw new Error("fixture_settled_failure");
          await lease.advance();
        },
      );
      await this.ctx.storage.put("outcome", "succeeded");
    } catch {
      await this.ctx.storage.put(
        "outcome",
        mode === "unknown" ? "unknown" : "failed",
      );
    }
  }

  async outcome(): Promise<string | undefined> {
    return this.ctx.storage.get<string>("outcome");
  }
}

/** Test-only transport around production admission and durable coordination. */
export default {
  async fetch(
    request: Request,
    env: SettlementEnv & {
      PROJECT_COORDINATOR: DurableObjectNamespace<ProjectCoordinator>;
    },
    _ctx: ExecutionContext,
  ): Promise<Response> {
    const url = new URL(request.url);
    const settlementId = url.searchParams.get("id") ?? "";
    if (url.pathname === "/__test/settlement") {
      // Deliberately no Worker waitUntil: pending internal DO I/O owns lifetime.
      await env.SETTLEMENT_RUNNER.getByName(settlementId).run(
        url.searchParams.get("mode") ?? "succeeded",
      );
      return new Response("settled");
    }
    if (url.pathname === "/__test/settlement-state") {
      return Response.json({
        pending:
          await env.SETTLEMENT_RECEIVER.getByName(settlementId).pending(),
        outcome: await env.SETTLEMENT_RUNNER.getByName(settlementId).outcome(),
        effects:
          await env.PROJECT_COORDINATOR.getByName(
            settlementId,
          ).inspectEffects(),
      });
    }
    if (url.pathname === "/__test/settlement-finish") {
      return Response.json(
        await env.SETTLEMENT_RECEIVER.getByName(settlementId).finish(
          url.searchParams.get("unknown") === "true",
        ),
      );
    }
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

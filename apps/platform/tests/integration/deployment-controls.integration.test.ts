import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import {
  formatDeploymentId,
  formatProjectId,
  newId,
  newUuidV7,
} from "@vibeeasy/contracts";
import { createConnectedDatabase, schema } from "@vibeeasy/db";
import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { expect, inject, it, vi } from "vitest";
import { createDatabaseScope } from "../../src/database-scope.js";
import { createDeploymentsHttp } from "../../src/deployments/http.js";
import { registerDeploymentsMcpTools } from "../../src/deployments/mcp.js";
import { createScopedDeploymentService } from "../../src/deployments/scoped-service.js";
import {
  type DeploymentPhase,
  DeploymentPhaseFailure,
  DeploymentService,
  deploymentStepKeys,
} from "../../src/deployments/service.js";
import type { Env } from "../../src/env.js";
import {
  enrichError,
  projectPrivateError,
  restError,
} from "../../src/errors.js";
import type { AppBindings } from "../../src/http/context.js";
import { createMcpToolRunner } from "../../src/mcp/runner.js";
import { Telemetry } from "../../src/observability.js";
import type { WorkflowExecutionStatus } from "../../src/workflows/control.js";
import { activationReceipt } from "./support/activation-receipt.js";
import { fixture } from "./support/production-migration-fixture.js";

async function setup(databaseRequired = true) {
  const f = await fixture(inject("databaseUrl"), { databaseRequired });
  const actor = { userId: newUuidV7() };
  const cleanup = async () => {
    try {
      await f.db.delete(schema.user).where(eq(schema.user.id, actor.userId));
    } finally {
      await f.cleanup();
    }
  };
  try {
    await f.db.insert(schema.user).values({
      id: actor.userId,
      name: "Release owner",
      email: `${actor.userId}@example.invalid`,
    });
    await f.db.insert(schema.workspaceMembers).values({
      workspaceId: f.workspaceId,
      userId: actor.userId,
      role: "owner",
    });
    await f.db
      .update(schema.developmentCheckpoints)
      .set({ reason: "manual" })
      .where(eq(schema.developmentCheckpoints.id, f.checkpointId));
    await f.db
      .update(schema.projects)
      .set({ desiredDeploymentId: f.deploymentId })
      .where(eq(schema.projects.id, f.projectId));
    const phases = Object.fromEntries(
      deploymentStepKeys.map((key) => [
        key,
        {
          execute: vi.fn(async () => {}),
          reconcile: vi.fn(async () => "unknown" as const),
        } satisfies DeploymentPhase,
      ]),
    ) as Record<(typeof deploymentStepKeys)[number], DeploymentPhase>;
    phases.activate.execute = vi.fn(async (context) =>
      activationReceipt(f.db, context),
    );
    const control = {
      status: vi.fn(async (): Promise<WorkflowExecutionStatus> => "errored"),
      restartFrom: vi.fn(async (_id: string, _step: { name: string }) => {}),
      terminate: vi.fn(
        async (_id: string): Promise<WorkflowExecutionStatus> => "terminated",
      ),
    };
    const service = new DeploymentService(
      f.db,
      phases,
      "apps.example.invalid",
      control,
    );
    const selectors = [
      actor,
      formatProjectId(f.projectId),
      formatDeploymentId(f.deploymentId),
    ] as const;
    const step = async (key: (typeof deploymentStepKeys)[number]) =>
      (
        await f.db
          .select()
          .from(schema.deploymentSteps)
          .where(
            and(
              eq(schema.deploymentSteps.deploymentId, f.deploymentId),
              eq(schema.deploymentSteps.key, key),
            ),
          )
      )[0];
    const product = async () =>
      (
        await f.db
          .select()
          .from(schema.deployments)
          .where(eq(schema.deployments.id, f.deploymentId))
      )[0];
    const fail = async (
      key: (typeof deploymentStepKeys)[number],
      outcome: "safe" | "unknown" | "never" = "safe",
    ) => {
      for (const prior of deploymentStepKeys.slice(
        0,
        deploymentStepKeys.indexOf(key),
      ))
        await service.runPhase(f.deploymentId, prior);
      vi.mocked(phases[key].execute).mockRejectedValueOnce(
        new DeploymentPhaseFailure(
          outcome,
          new Error("controlled phase failure"),
        ),
      );
      return service.runPhase(f.deploymentId, key);
    };
    return {
      ...f,
      actor,
      cleanup,
      phases,
      control,
      service,
      selectors,
      step,
      product,
      fail,
    };
  } catch (error) {
    await cleanup();
    throw error;
  }
}

it.each([
  "rest",
  "modern",
  "legacy",
  "sink_failure",
  "scope_cleanup",
  "retry",
] as const)(
  "actual scoped %s cancellation captures failed phase inspection once with request correlation and reconciling truth",
  async (mode) => {
    const f = await setup();
    const clients: Client[] = [];
    try {
      expect(await f.fail("build", "unknown")).toBe("reconciling");
      const records: Record<string, unknown>[] = [],
        defects: Record<string, unknown>[] = [];
      const operationId = newUuidV7(),
        requestId = newId("request");
      const emit = (record: Record<string, unknown>) => {
        records.push(record);
      };
      const telemetry = new Telemetry(
        {
          service: "platform",
          environment: "test",
          release: "459-fixture",
          trace_id: newUuidV7(),
          request_id: requestId,
        },
        { operation_id: operationId },
        {
          log: emit,
          info: emit,
          warn: emit,
          error: (record) => {
            if (mode === "sink_failure")
              throw new Error("owned console sink unavailable");
            emit(record);
          },
        },
        undefined,
        (_error, fields) => {
          defects.push(fields);
        },
      );
      const inspect = vi.fn(async () => {
        throw new Error("distinct public build inspection unavailable", {
          cause: new Error("owned underlying receipt lookup failure"),
        });
      });
      const env = {
        VIBEEASY_ENVIRONMENT: "test",
        HYPERDRIVE: { connectionString: inject("databaseUrl") },
        DEPLOYMENT_BUILD_RUNNER: { getByName: () => ({ inspect }) },
        DEPLOYMENT_WORKFLOW: {
          get: async () => ({
            status: async () => ({ status: "errored" }),
            terminate: f.control.terminate,
            restart: f.control.restartFrom,
          }),
        },
        VIBEEASY_APPS_DOMAIN: "apps.example.invalid",
      } as unknown as Env;
      const ordinary = createDatabaseScope(env);
      const withDatabase: typeof ordinary =
        mode === "scope_cleanup"
          ? async (action) => {
              await ordinary(action);
              throw enrichError(
                new Error("distinct control database close rejection"),
                { phase: "database_cleanup" },
              );
            }
          : ordinary;
      const service = createScopedDeploymentService(
        withDatabase,
        env.VIBEEASY_APPS_DOMAIN,
        env,
        telemetry.child({ actor_id: f.actor.userId }),
      );
      if (mode === "rest") {
        const app = new Hono<AppBindings>();
        app.use("*", async (c, next) => {
          c.set("actor", f.actor);
          c.set("telemetry", telemetry);
          await next();
        });
        app.onError((error, c) =>
          restError(error, c.get("telemetry").capture(error)),
        );
        app.route("/projects", createDeploymentsHttp());
        const response = await app.request(
          `/projects/${f.selectors[1]}/deployments/${f.selectors[2]}/cancel`,
          { method: "POST" },
          env,
        );
        expect(response.status).toBe(200);
        expect(await response.json()).toMatchObject({ status: "reconciling" });
      } else if (mode === "modern" || mode === "legacy") {
        const handler = createMcpHandler(
          () => {
            const server = new McpServer({
              name: "459-controls",
              version: "1",
            });
            registerDeploymentsMcpTools(
              server,
              service,
              f.actor,
              createMcpToolRunner(new Set(["projects:write"]), telemetry),
            );
            return server;
          },
          { legacy: "stateless" },
        );
        const client = new Client(
          { name: "459-client", version: "1" },
          {
            versionNegotiation: {
              mode: mode === "legacy" ? "legacy" : { pin: "2026-07-28" },
            },
          },
        );
        clients.push(client);
        await client.connect(
          new StreamableHTTPClientTransport(new URL("http://localhost/mcp"), {
            fetch: (input, init) => handler.fetch(new Request(input, init)),
          }),
        );
        const result = await client.callTool({
          name: "deployments.cancel",
          arguments: {
            project_id: f.selectors[1],
            deployment_id: f.selectors[2],
          },
        });
        expect(result.isError).not.toBe(true);
        expect(result.structuredContent).toMatchObject({
          status: "reconciling",
        });
      } else if (mode === "scope_cleanup" || mode === "retry") {
        const error = await service[mode === "retry" ? "retry" : "cancel"](
          ...f.selectors,
        ).catch((error) => error);
        telemetry.capture(error); // The real transport owner would see this throw.
      } else
        expect((await service.cancel(...f.selectors)).status).toBe(
          "reconciling",
        );
      const failures = records.filter(
        (record) => record.event === "platform.error",
      );
      expect(failures).toHaveLength(mode === "sink_failure" ? 0 : 1);
      expect(defects).toHaveLength(1);
      const record = defects[0];
      expect(record).toMatchObject({
        operation_id: operationId,
        request_id: requestId,
        actor_id: f.actor.userId,
        project_id: f.selectors[1],
        deployment_id: f.selectors[2],
        phase: "build.inspect",
      });
      const evidence = JSON.stringify(record?.["exception.evidence"]);
      expect(evidence).toContain(
        "distinct public build inspection unavailable",
      );
      expect(evidence).toContain("owned underlying receipt lookup failure");
      if (mode === "scope_cleanup")
        expect(evidence).toContain("distinct control database close rejection");
      expect((await f.product())?.status).toBe("reconciling");
      if (mode !== "retry")
        expect((await f.product())?.cancelRequestedAt).toBeInstanceOf(Date);
      expect(inspect).toHaveBeenCalledOnce();
      expect(f.control.restartFrom).not.toHaveBeenCalled();
      expect(f.control.terminate).not.toHaveBeenCalled();
    } finally {
      for (const client of clients) await client.close();
      await f.cleanup();
    }
  },
);

it("retains restart and failed status causes without another admitted restart", async () => {
  const f = await setup();
  try {
    await f.fail("build");
    f.control.restartFrom.mockRejectedValueOnce(
      new Error("distinct restart response lost"),
    );
    f.control.status
      .mockResolvedValueOnce("errored")
      .mockRejectedValueOnce(new Error("distinct restart status unavailable"));
    const error = await f.service.retry(...f.selectors).catch((error) => error);
    const evidence = JSON.stringify(projectPrivateError(error).evidence);
    expect(evidence).toContain("distinct restart response lost");
    expect(evidence).toContain("distinct restart status unavailable");
    expect((await f.step("build"))?.restartRequestedAt).toBeInstanceOf(Date);
    expect(f.control.restartFrom).toHaveBeenCalledOnce();
    await expect(f.service.retry(...f.selectors)).rejects.toMatchObject({
      code: "deployment.outcome_unknown",
    });
    expect(f.control.restartFrom).toHaveBeenCalledOnce();
  } finally {
    await f.cleanup();
  }
});

it("actual public cancel preserves terminate and status failure through WorkflowControl", async () => {
  const f = await setup();
  try {
    const terminate = vi.fn(async () => {
      throw new Error("distinct terminate reply lost");
    });
    const status = vi.fn(async () => {
      throw new Error("distinct termination status unavailable");
    });
    const env = {
      HYPERDRIVE: { connectionString: inject("databaseUrl") },
      DEPLOYMENT_WORKFLOW: { get: async () => ({ terminate, status }) },
    } as unknown as Env;
    const service = createScopedDeploymentService(
      createDatabaseScope(env),
      "apps.example.invalid",
      env,
    );
    const error = await service.cancel(...f.selectors).catch((error) => error);
    const evidence = JSON.stringify(projectPrivateError(error).evidence);
    expect(evidence).toContain("distinct terminate reply lost");
    expect(evidence).toContain("distinct termination status unavailable");
    expect((await f.product())?.cancelRequestedAt).toBeInstanceOf(Date);
    expect((await f.service.inspect(...f.selectors)).status).toBe(
      "cancel_requested",
    );
    expect(terminate).toHaveBeenCalledOnce();
    expect(status).toHaveBeenCalledOnce();
  } finally {
    await f.cleanup();
  }
});

it.each(["build", "migrate", "publish", "health"] as const)(
  "retries safe %s at the exact same step/deployment and preserves successful prior work",
  async (key) => {
    const f = await setup();
    try {
      expect(await f.fail(key)).toBe("failed");
      expect((await f.service.inspect(...f.selectors)).error?.retry).toBe(
        "safe",
      );
      f.control.restartFrom.mockImplementationOnce(async (id, from) => {
        expect(id).toBe(f.deploymentId);
        expect(from).toEqual({ name: key, type: "do" });
        expect(await f.step(key)).toMatchObject({
          attempt: 1,
          restartRequestedAt: expect.any(Date),
          restartConfirmedAt: null,
        });
      });
      expect((await f.service.retry(...f.selectors)).status).toBe("running");
      await f.service.retry(...f.selectors);
      expect(f.control.restartFrom).toHaveBeenCalledOnce();
      expect(await f.service.runPhase(f.deploymentId, key)).toBe("succeeded");
      expect(await f.step(key)).toMatchObject({
        attempt: 2,
        restartRequestedAt: null,
        restartConfirmedAt: null,
      });
      for (const prior of deploymentStepKeys.slice(
        0,
        deploymentStepKeys.indexOf(key),
      ))
        expect(f.phases[prior].execute).toHaveBeenCalledOnce();
      expect(f.phases[key].execute).toHaveBeenLastCalledWith({
        projectId: f.projectId,
        deploymentId: f.deploymentId,
        checkpointId: f.checkpointId,
      });
    } finally {
      await f.cleanup();
    }
  },
);

it.each(["publish", "migrate", "activate"] as const)(
  "unknown %s cannot restart or re-execute until the owning exact inspector settles it",
  async (key) => {
    const f = await setup();
    try {
      expect(await f.fail(key, "unknown")).toBe("reconciling");
      await expect(f.service.retry(...f.selectors)).rejects.toMatchObject({
        code: "deployment.outcome_unknown",
      });
      expect(f.control.restartFrom).not.toHaveBeenCalled();
      expect(f.phases[key].execute).toHaveBeenCalledOnce();
      expect(f.phases[key].reconcile).toHaveBeenCalledOnce();
      if (key !== "activate") {
        vi.mocked(f.phases[key].reconcile).mockResolvedValueOnce("retry_safe");
        await f.service.retry(...f.selectors);
        expect(f.control.restartFrom).toHaveBeenCalledWith(f.deploymentId, {
          name: key,
          type: "do",
        });
        expect(f.phases[key].execute).toHaveBeenCalledOnce();
      }
    } finally {
      await f.cleanup();
    }
  },
);

it("exactly reconciled publish success resumes its suffix without another upload", async () => {
  const f = await setup();
  try {
    await f.fail("publish", "unknown");
    vi.mocked(f.phases.publish.reconcile).mockResolvedValueOnce("succeeded");
    await f.service.retry(...f.selectors);
    expect(await f.step("publish")).toMatchObject({
      status: "succeeded",
      attempt: 1,
    });
    expect(f.control.restartFrom).toHaveBeenCalledWith(f.deploymentId, {
      name: "publish",
      type: "do",
    });
    expect(await f.service.runPhase(f.deploymentId, "publish")).toBe(
      "succeeded",
    );
    expect(await f.service.runPhase(f.deploymentId, "health")).toBe(
      "succeeded",
    );
    expect(f.phases.publish.execute).toHaveBeenCalledOnce();
  } finally {
    await f.cleanup();
  }
});

it("lost restart response retains the one request and never emits a duplicate even on fresh clients", async () => {
  const f = await setup();
  try {
    await f.fail("build");
    f.control.restartFrom.mockRejectedValueOnce(
      new Error("lost restart response"),
    );
    await expect(f.service.retry(...f.selectors)).rejects.toMatchObject({
      code: "deployment.outcome_unknown",
    });
    const fresh = new DeploymentService(f.db, f.phases, undefined, f.control);
    await expect(fresh.retry(...f.selectors)).rejects.toMatchObject({
      code: "deployment.outcome_unknown",
    });
    expect(f.control.restartFrom).toHaveBeenCalledOnce();
    expect(await f.step("build")).toMatchObject({
      attempt: 1,
      restartRequestedAt: expect.any(Date),
      restartConfirmedAt: null,
    });
    f.control.status.mockResolvedValueOnce("running");
    await fresh.retry(...f.selectors);
    expect(await f.step("build")).toMatchObject({
      restartConfirmedAt: expect.any(Date),
    });
    expect(f.control.restartFrom).toHaveBeenCalledOnce();
  } finally {
    await f.cleanup();
  }
});

it("independent concurrent PostgreSQL callers admit one restart for a step attempt", async () => {
  const f = await setup();
  const otherHandle = await createConnectedDatabase(inject("databaseUrl"));
  const other = otherHandle.db;
  try {
    await f.fail("build");
    await Promise.allSettled([
      f.service.retry(...f.selectors),
      new DeploymentService(other, f.phases, undefined, f.control).retry(
        ...f.selectors,
      ),
    ]);
    expect(f.control.restartFrom).toHaveBeenCalledOnce();
    expect(await f.step("build")).toMatchObject({
      attempt: 1,
      restartRequestedAt: expect.any(Date),
    });
  } finally {
    await otherHandle.close();
    await f.cleanup();
  }
});

it.each(["supersede", "revoke", "cancel"] as const)(
  "fresh restart admission rejects %s after execution evidence was read",
  async (change) => {
    const f = await setup();
    try {
      await f.fail("build");
      f.control.status.mockImplementationOnce(async () => {
        if (change === "supersede")
          await f.db
            .update(schema.projects)
            .set({ desiredDeploymentId: null })
            .where(eq(schema.projects.id, f.projectId));
        if (change === "revoke")
          await f.db
            .delete(schema.workspaceMembers)
            .where(eq(schema.workspaceMembers.userId, f.actor.userId));
        if (change === "cancel")
          await f.db
            .update(schema.deployments)
            .set({ cancelRequestedAt: new Date() })
            .where(eq(schema.deployments.id, f.deploymentId));
        return "errored";
      });
      await expect(f.service.retry(...f.selectors)).rejects.toMatchObject({
        code:
          change === "revoke"
            ? "workspace.not_found"
            : "deployment.retry_not_allowed",
      });
      expect(f.control.restartFrom).not.toHaveBeenCalled();
      expect((await f.step("build"))?.restartRequestedAt).toBeNull();
    } finally {
      await f.cleanup();
    }
  },
);

it("missing/expired execution leaves a safe failure unchanged and does not create another execution", async () => {
  const f = await setup();
  try {
    await f.fail("build");
    f.control.status.mockRejectedValueOnce(new Error("retention expired"));
    await expect(f.service.retry(...f.selectors)).rejects.toMatchObject({
      code: "deployment.execution_unavailable",
    });
    expect((await f.product())?.status).toBe("failed");
    expect((await f.step("build"))?.restartRequestedAt).toBeNull();
    expect(f.control.restartFrom).not.toHaveBeenCalled();
  } finally {
    await f.cleanup();
  }
});

it("cancellation persists request before control, then confirms stopped future work without running a phase", async () => {
  const f = await setup();
  try {
    f.control.terminate.mockImplementationOnce(async () => {
      expect((await f.product())?.status).toBe("queued");
      expect((await f.service.inspect(...f.selectors)).status).toBe(
        "cancel_requested",
      );
      return "terminated";
    });
    expect((await f.service.cancel(...f.selectors)).status).toBe("cancelled");
    await f.service.cancel(...f.selectors);
    expect(f.control.terminate).toHaveBeenCalledOnce();
    expect(await f.service.runPhase(f.deploymentId, "build")).toBe("stopped");
    expect(f.phases.build.execute).not.toHaveBeenCalled();
  } finally {
    await f.cleanup();
  }
});

it("cancel during live provider I/O does not terminate it and the next gate stops the suffix", async () => {
  const f = await setup();
  const entered = Promise.withResolvers<void>(),
    release = Promise.withResolvers<void>();
  let running: Promise<unknown> | undefined;
  try {
    f.control.status.mockResolvedValue("running");
    vi.mocked(f.phases.build.execute).mockImplementationOnce(async () => {
      entered.resolve();
      await release.promise;
    });
    running = f.service.runPhase(f.deploymentId, "build");
    await entered.promise;
    expect((await f.service.cancel(...f.selectors)).status).toBe(
      "cancel_requested",
    );
    expect(f.control.terminate).not.toHaveBeenCalled();
    release.resolve();
    expect(await running).toBe("stopped");
    expect(await f.service.runPhase(f.deploymentId, "database")).toBe(
      "stopped",
    );
    expect(f.phases.database.execute).not.toHaveBeenCalled();
    expect((await f.product())?.status).toBe("cancelled");
  } finally {
    release.resolve();
    await running;
    await f.cleanup();
  }
});

it("lost terminate response preserves cancel_requested; repeated control converges without rollback", async () => {
  const f = await setup();
  try {
    f.control.terminate.mockRejectedValueOnce(
      new Error("lost termination response"),
    );
    await expect(f.service.cancel(...f.selectors)).rejects.toMatchObject({
      code: "deployment.outcome_unknown",
    });
    expect((await f.service.inspect(...f.selectors)).status).toBe(
      "cancel_requested",
    );
    expect((await f.service.cancel(...f.selectors)).status).toBe("cancelled");
    expect(f.control.restartFrom).not.toHaveBeenCalled();
  } finally {
    await f.cleanup();
  }
});

it("cancellation against an admitted unknown activation confirms observed serving success; late retry/cancel cannot downgrade it", async () => {
  const f = await setup();
  try {
    for (const key of deploymentStepKeys.slice(0, -1))
      await f.service.runPhase(f.deploymentId, key);
    vi.mocked(f.phases.activate.execute).mockImplementationOnce(
      async (context) => {
        await activationReceipt(f.db, context);
        throw new Error("lost activation response");
      },
    );
    expect(await f.service.runPhase(f.deploymentId, "activate")).toBe(
      "reconciling",
    );
    expect((await f.service.cancel(...f.selectors)).status).toBe("reconciling");
    expect(f.control.terminate).not.toHaveBeenCalled();
    vi.mocked(f.phases.activate.reconcile).mockResolvedValueOnce("succeeded");
    expect((await f.service.cancel(...f.selectors)).status).toBe("succeeded");
    expect((await f.service.retry(...f.selectors)).current).toBe(true);
    expect((await f.service.cancel(...f.selectors)).status).toBe("succeeded");
    expect(f.phases.activate.execute).toHaveBeenCalledOnce();
    expect(f.control.restartFrom).not.toHaveBeenCalled();
    expect(f.control.terminate).not.toHaveBeenCalled();
  } finally {
    await f.cleanup();
  }
});

it("obsolete safe failure is not advertised as retryable and foreign/unauthorized selectors never reach Workflow control", async () => {
  const f = await setup();
  try {
    await f.fail("build");
    await f.db
      .update(schema.projects)
      .set({ desiredDeploymentId: null })
      .where(eq(schema.projects.id, f.projectId));
    expect((await f.service.inspect(...f.selectors)).error?.retry).toBe(
      "never",
    );
    await expect(f.service.retry(...f.selectors)).rejects.toMatchObject({
      code: "deployment.retry_not_allowed",
    });
    await expect(
      f.service.cancel(
        f.actor,
        f.selectors[1],
        formatDeploymentId(newUuidV7()),
      ),
    ).rejects.toMatchObject({ code: "deployment.not_found" });
    await f.db
      .delete(schema.workspaceMembers)
      .where(eq(schema.workspaceMembers.userId, f.actor.userId));
    await expect(f.service.cancel(...f.selectors)).rejects.toMatchObject({
      code: "workspace.not_found",
    });
    expect(f.control.status).not.toHaveBeenCalled();
    expect(f.control.terminate).not.toHaveBeenCalled();
  } finally {
    await f.cleanup();
  }
});

it.each(["modern", "legacy"] as const)(
  "REST/%s MCP controls share durable intent and reject caller plumbing/read-only scopes",
  async (mode) => {
    const f = await setup();
    const clients: Client[] = [];
    try {
      await f.fail("build");
      const env = {
        HYPERDRIVE: { connectionString: inject("databaseUrl") },
        DEPLOYMENT_WORKFLOW: {
          get: async () => ({
            status: async () => ({ status: await f.control.status() }),
            restart: async ({ from }: { from: { name: string } }) =>
              f.control.restartFrom(f.deploymentId, from),
            terminate: async () => {
              await f.control.terminate(f.deploymentId);
              f.control.status.mockResolvedValue("terminated");
            },
          }),
        },
        VIBEEASY_APPS_DOMAIN: "apps.example.invalid",
      } as unknown as Env;
      const service = createScopedDeploymentService(
        createDatabaseScope(env),
        env.VIBEEASY_APPS_DOMAIN,
        env,
      );
      const app = new Hono<AppBindings>();
      app.use("*", async (c, next) => {
        c.set("actor" as never, f.actor as never);
        await next();
      });
      app.onError((error) => restError(error));
      app.route("/v1/projects", createDeploymentsHttp());
      const path = `/v1/projects/${f.selectors[1]}/deployments/${f.selectors[2]}`;
      expect(
        (
          await app.request(
            `${path}/retry`,
            {
              method: "POST",
              body: JSON.stringify({ step: "activate", rollback: true }),
            },
            env,
          )
        ).status,
      ).toBe(400);
      const makeClient = async (scopes: string[]) => {
        const handler = createMcpHandler(
          () => {
            const server = new McpServer({
              name: "release-controls",
              version: "1",
            });
            registerDeploymentsMcpTools(
              server,
              service,
              f.actor,
              createMcpToolRunner(new Set(scopes), {
                capture: vi.fn(),
              } as never),
            );
            return server;
          },
          { legacy: "stateless" },
        );
        const client = new Client(
          { name: "release-client", version: "1" },
          {
            versionNegotiation: {
              mode: mode === "legacy" ? "legacy" : { pin: "2026-07-28" },
            },
          },
        );
        clients.push(client);
        await client.connect(
          new StreamableHTTPClientTransport(new URL("http://localhost/mcp"), {
            fetch: (input, init) => handler.fetch(new Request(input, init)),
          }),
        );
        return client;
      };
      const args = {
        project_id: f.selectors[1],
        deployment_id: f.selectors[2],
      };
      const reader = await makeClient(["projects:read"]);
      for (const action of ["retry", "cancel"])
        expect(
          (
            await reader.callTool({
              name: `deployments.${action}`,
              arguments: args,
            })
          ).isError,
        ).toBe(true);
      expect(f.control.restartFrom).not.toHaveBeenCalled();
      expect((await f.product()).cancelRequestedAt).toBeNull();
      const writer = await makeClient(["projects:write"]);
      const tools = (await writer.listTools()).tools;
      for (const action of ["retry", "cancel"]) {
        const tool = tools.find(
          (tool) => tool.name === `deployments.${action}`,
        );
        if (!tool) throw new Error("Control missing from discovery");
        expect(Object.keys(tool.inputSchema.properties ?? {})).toEqual([
          "project_id",
          "deployment_id",
        ]);
        expect(tool.annotations).toMatchObject({
          readOnlyHint: false,
          idempotentHint: true,
        });
      }
      const invalid = await writer.callTool({
        name: "deployments.retry",
        arguments: { ...args, step: "activate" },
      });
      expect(invalid.isError).toBe(true);
      const restRetry = await app.request(
        `${path}/retry`,
        { method: "POST", body: "" },
        env,
      );
      expect(restRetry.status).toBe(200);
      const retried = await writer.callTool({
        name: "deployments.retry",
        arguments: args,
      });
      expect(retried.structuredContent).toEqual(await restRetry.json());
      expect(f.control.restartFrom).toHaveBeenCalledTimes(1);
      const restCancel = await app.request(
        `${path}/cancel`,
        { method: "POST", body: "" },
        env,
      );
      expect(restCancel.status).toBe(200);
      const cancelled = await writer.callTool({
        name: "deployments.cancel",
        arguments: args,
      });
      expect(cancelled.structuredContent).toEqual(await restCancel.json());
      const text = cancelled.content
        .filter((item) => item.type === "text")
        .map((item) => item.text)
        .join("\n");
      expect(text).toContain("status: cancelled");
      expect(text).toContain(f.selectors[2]);
      expect(text).toContain("cancellation never means rollback");
      expect(f.control.terminate).toHaveBeenCalledTimes(1);
    } finally {
      for (const client of clients) await client.close();
      await f.cleanup();
    }
  },
);

it("retains cancellation intent when accepted termination still reports nonterminal execution", async () => {
  const f = await setup();
  try {
    f.control.terminate.mockResolvedValue("running");
    await expect(f.service.cancel(...f.selectors)).rejects.toMatchObject({
      code: "deployment.outcome_unknown",
    });
    expect((await f.product()).cancelRequestedAt).not.toBeNull();
    expect((await f.service.inspect(...f.selectors)).status).toBe(
      "cancel_requested",
    );
    f.control.terminate.mockResolvedValue("terminated");
    expect((await f.service.cancel(...f.selectors)).status).toBe("cancelled");
  } finally {
    await f.cleanup();
  }
});

it("PostgreSQL rejects restart confirmation without a persisted request", async () => {
  const f = await setup();
  try {
    await f.fail("build");
    await expect(
      f.db
        .update(schema.deploymentSteps)
        .set({ restartConfirmedAt: new Date() })
        .where(
          and(
            eq(schema.deploymentSteps.deploymentId, f.deploymentId),
            eq(schema.deploymentSteps.key, "build"),
          ),
        ),
    ).rejects.toMatchObject({
      cause: {
        code: "23514",
        constraint: "deployment_steps_restart_confirmed_requested",
      },
    });
  } finally {
    await f.cleanup();
  }
});

it("source-only retry selects publish after skipped prerequisites and observation advertises safe retry", async () => {
  const f = await setup(false);
  try {
    expect(await f.fail("publish")).toBe("failed");
    const observed = await f.service.inspect(...f.selectors);
    expect(observed.error?.retry).toBe("safe");
    expect(
      observed.steps.filter((s) => s.status === "skipped").map((s) => s.key),
    ).toEqual(["database", "migrate"]);
    await f.service.retry(...f.selectors);
    expect(f.control.restartFrom).toHaveBeenCalledWith(f.deploymentId, {
      name: "publish",
      type: "do",
    });
    expect(await f.service.runPhase(f.deploymentId, "publish")).toBe(
      "succeeded",
    );
    expect(f.phases.database.execute).not.toHaveBeenCalled();
    expect(f.phases.migrate.execute).not.toHaveBeenCalled();
  } finally {
    await f.cleanup();
  }
});

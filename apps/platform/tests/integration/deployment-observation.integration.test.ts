import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import {
  DeploymentResourceSchema,
  DeploymentsListResultSchema,
  deploymentStepKeys,
  formatDeploymentId,
  formatProjectId,
  newUuidV7,
  ProductionResourceSchema,
} from "@vibeeasy/contracts";
import { createConnectedDatabase, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, expect, inject, it, vi } from "vitest";
import { createDeploymentsHttp } from "../../src/deployments/http.js";
import { DeploymentIntentService } from "../../src/deployments/intent.js";
import { registerDeploymentsMcpTools } from "../../src/deployments/mcp.js";
import { DeploymentService } from "../../src/deployments/service.js";
import type { Env } from "../../src/env.js";
import { restError } from "../../src/errors.js";
import type { AppBindings } from "../../src/http/context.js";
import { createMcpToolRunner } from "../../src/mcp/runner.js";
import { ProjectsService } from "../../src/projects/service.js";
import { fixture } from "./support/production-migration-fixture.js";

afterEach(() => vi.restoreAllMocks());

async function observationFixture() {
  const f = await fixture(inject("databaseUrl"));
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
      name: "Observer",
      email: `${actor.userId}@example.invalid`,
    });
    await f.db.insert(schema.workspaceMembers).values({
      workspaceId: f.workspaceId,
      userId: actor.userId,
      role: "owner",
    });
    const [source] = await f.db
      .select()
      .from(schema.developmentCheckpoints)
      .where(eq(schema.developmentCheckpoints.id, f.checkpointId));
    if (!source) throw new Error("Fixture source missing");
    let sequence = 1;
    const release = async (
      status: typeof schema.deployments.$inferInsert.status = "queued",
      createdAt = new Date(),
    ) => {
      const checkpointId = newUuidV7(),
        id = newUuidV7();
      await f.db
        .insert(schema.developmentCheckpoints)
        .values({ ...source, id: checkpointId, sequence: ++sequence });
      await f.db.insert(schema.deployments).values({
        id,
        projectId: f.projectId,
        sourceCheckpointId: checkpointId,
        status,
        createdAt,
        url: "https://provider.invalid/private",
        errorCode: "private SQL and token",
      });
      return id;
    };
    return {
      ...f,
      actor,
      release,
      publicId: formatProjectId(f.projectId),
      service: new DeploymentService(f.db, {}, "apps.example.invalid"),
      cleanup,
    };
  } catch (error) {
    await cleanup();
    throw error;
  }
}

it("observes no production, queued and failed first releases without fabricating a current URL", async () => {
  const f = await observationFixture();
  try {
    await f.db
      .update(schema.projects)
      .set({ desiredDeploymentId: f.deploymentId })
      .where(eq(schema.projects.id, f.projectId));
    let result = ProductionResourceSchema.parse(
      await f.service.production(f.actor, f.publicId),
    );
    expect(result.current).toBeNull();
    expect(result.production_url).toBeNull();
    expect(result.desired?.status).toBe("queued");
    expect(result.desired?.steps.map((step) => step.status)).toEqual(
      deploymentStepKeys.map(() => "pending"),
    );
    await f.db
      .update(schema.deployments)
      .set({ status: "failed", errorCode: "private SQL" })
      .where(eq(schema.deployments.id, f.deploymentId));
    result = await f.service.production(f.actor, f.publicId);
    expect(result.current).toBeNull();
    expect(result.desired?.status).toBe("failed");
    await f.db
      .update(schema.projects)
      .set({ desiredDeploymentId: null })
      .where(eq(schema.projects.id, f.projectId));
    await f.db
      .delete(schema.deployments)
      .where(eq(schema.deployments.id, f.deploymentId));
    expect(await f.service.production(f.actor, f.publicId)).toMatchObject({
      current: null,
      desired: null,
      latest: null,
      production_url: null,
    });
  } finally {
    await f.cleanup();
  }
});

it("follows the active pointer through failed/superseded latest and distinct desired releases; omits private identities", async () => {
  const f = await observationFixture();
  try {
    await f.db
      .update(schema.deployments)
      .set({ status: "succeeded" })
      .where(eq(schema.deployments.id, f.deploymentId));
    const desired = await f.release("queued", new Date(Date.now() + 1000));
    const latest = await f.release("failed", new Date(Date.now() + 2000));
    await f.db
      .update(schema.projects)
      .set({
        activeDeploymentId: f.deploymentId,
        desiredDeploymentId: desired,
      })
      .where(eq(schema.projects.id, f.projectId));
    for (const status of ["failed", "superseded"] as const) {
      await f.db
        .update(schema.deployments)
        .set({ status })
        .where(eq(schema.deployments.id, latest));
      const result = ProductionResourceSchema.parse(
        await f.service.production(f.actor, f.publicId),
      );
      expect(result.current).toMatchObject({
        id: formatDeploymentId(f.deploymentId),
        current: true,
        desired: false,
      });
      expect(result.desired).toMatchObject({
        id: formatDeploymentId(desired),
        current: false,
        desired: true,
      });
      expect(result.latest?.id).toBe(formatDeploymentId(latest));
      expect(result.production_url).toBe(
        `https://prj-${f.publicId.slice(4)}.apps.example.invalid`,
      );
      const wire = JSON.stringify(result);
      for (const privateValue of [
        f.projectId,
        f.deploymentId,
        f.checkpointId,
        f.sourceBackupId,
        f.providerId,
        "private-script",
        "provider.invalid",
        "private SQL",
      ])
        expect(wire).not.toContain(privateValue);
    }
  } finally {
    await f.cleanup();
  }
});

it("maps actual statuses and ordered steps, distinguishing cancellation intent and uncertain effects", async () => {
  const f = await observationFixture();
  try {
    await f.db.insert(schema.deploymentSteps).values([
      {
        deploymentId: f.deploymentId,
        key: "health",
        status: "failed",
        retrySafe: true,
        errorCode: "private",
      },
      { deploymentId: f.deploymentId, key: "build", status: "succeeded" },
    ]);
    for (const status of [
      "queued",
      "building",
      "deploying",
      "succeeded",
      "failed",
      "cancelled",
      "superseded",
      "reconciling",
    ] as const) {
      await f.db
        .update(schema.deployments)
        .set({ status })
        .where(eq(schema.deployments.id, f.deploymentId));
      const result = DeploymentResourceSchema.parse(
        await f.service.inspect(
          f.actor,
          f.publicId,
          formatDeploymentId(f.deploymentId),
        ),
      );
      expect(result.status).toBe(
        ["building", "deploying"].includes(status) ? "running" : status,
      );
      expect(
        (
          await new DeploymentIntentService(f.db).inspectCheckpoint(
            f.projectId,
            f.checkpointId,
          )
        )?.status,
      ).toBe(result.status);
      expect(result.steps.map((step) => step.key)).toEqual([
        ...deploymentStepKeys,
      ]);
      expect(result.steps[4]?.error).toEqual({
        code: "deployment.failed",
        retry: "safe",
      });
      if (status === "reconciling")
        expect(result.error?.retry).toBe("inspect_first");
    }
    await f.db
      .update(schema.deployments)
      .set({ status: "deploying", cancelRequestedAt: new Date() })
      .where(eq(schema.deployments.id, f.deploymentId));
    expect(
      (
        await f.service.inspect(
          f.actor,
          f.publicId,
          formatDeploymentId(f.deploymentId),
        )
      ).status,
    ).toBe("cancel_requested");
    await f.db
      .update(schema.deployments)
      .set({ status: "reconciling" })
      .where(eq(schema.deployments.id, f.deploymentId));
    await f.db
      .insert(schema.deploymentSteps)
      .values(
        deploymentStepKeys.map((key) => ({
          deploymentId: f.deploymentId,
          key,
        })),
      )
      .onConflictDoNothing();
    await f.db
      .update(schema.deploymentSteps)
      .set({ status: "reconciling", retrySafe: false })
      .where(eq(schema.deploymentSteps.deploymentId, f.deploymentId));
    const result = await f.service.inspect(
      f.actor,
      f.publicId,
      formatDeploymentId(f.deploymentId),
    );
    expect(result.status).toBe("reconciling");
    expect(
      result.steps.every((step) => step.error?.retry === "inspect_first"),
    ).toBe(true);
  } finally {
    await f.cleanup();
  }
});

it("keeps keyset pages stable under new insertion, equal timestamps and submillisecond precision", async () => {
  const f = await observationFixture();
  try {
    await f.db.$client.query(
      "UPDATE deployments SET created_at = '2026-01-01T00:00:00Z' WHERE id = $1",
      [f.deploymentId],
    );
    const ids = [await f.release(), await f.release(), await f.release()]
      .sort()
      .reverse();
    for (const id of ids)
      await f.db.$client.query(
        "UPDATE deployments SET created_at = '2026-10-01T00:00:00.123456Z' WHERE id = $1",
        [id],
      );
    const page1 = DeploymentsListResultSchema.parse(
      await f.service.history(f.actor, { project_id: f.publicId, limit: 1 }),
    );
    expect(page1.deployments[0]?.id).toBe(formatDeploymentId(ids[0] ?? ""));
    const newId = await f.release("queued", new Date("2026-10-02"));
    const collected = page1.deployments.map((row) => row.id);
    let cursor = page1.next_cursor;
    while (cursor) {
      const page = await f.service.history(f.actor, {
        project_id: f.publicId,
        limit: 1,
        cursor,
      });
      collected.push(...page.deployments.map((row) => row.id));
      cursor = page.next_cursor;
    }
    expect(collected).toEqual([...ids, f.deploymentId].map(formatDeploymentId));
    expect(collected).not.toContain(formatDeploymentId(newId));
    for (const limit of [0, 101, 1.5])
      await expect(
        f.service.history(f.actor, { project_id: f.publicId, limit }),
      ).rejects.toMatchObject({ code: "request.validation_failed" });
    await expect(
      f.service.history(f.actor, { project_id: f.publicId, cursor: "bad" }),
    ).rejects.toMatchObject({ code: "request.validation_failed" });
  } finally {
    await f.cleanup();
  }
});

it("reauthorizes every read, binds deployment and cursor to Project, and leaves activity unchanged", async () => {
  const a = await observationFixture(),
    b = await observationFixture();
  try {
    await a.release();
    const page = await a.service.history(a.actor, {
      project_id: a.publicId,
      limit: 1,
    });
    await expect(
      b.service.history(b.actor, {
        project_id: b.publicId,
        cursor: page.next_cursor ?? "",
      }),
    ).rejects.toMatchObject({ code: "request.validation_failed" });
    await expect(
      a.service.inspect(
        a.actor,
        a.publicId,
        formatDeploymentId(b.deploymentId),
      ),
    ).rejects.toMatchObject({ code: "deployment.not_found" });
    const before = await a.db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, a.projectId));
    await a.service.production(a.actor, a.publicId);
    await a.service.inspect(
      a.actor,
      a.publicId,
      formatDeploymentId(a.deploymentId),
    );
    expect(
      await a.db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, a.projectId)),
    ).toEqual(before);
    await a.db
      .delete(schema.workspaceMembers)
      .where(eq(schema.workspaceMembers.userId, a.actor.userId));
    for (const read of [
      () => a.service.production(a.actor, a.publicId),
      () =>
        a.service.inspect(
          a.actor,
          a.publicId,
          formatDeploymentId(a.deploymentId),
        ),
      () => a.service.history(a.actor, { project_id: a.publicId }),
    ])
      await expect(read()).rejects.toMatchObject({
        code: "workspace.not_found",
      });
  } finally {
    try {
      await a.cleanup();
    } finally {
      await b.cleanup();
    }
  }
});

it.each(["modern", "legacy"] as const)(
  "serves identical REST/%s MCP state and supports content-only continuation with read scopes",
  async (mode) => {
    const f = await observationFixture();
    let client: Client | undefined;
    try {
      await f.db
        .update(schema.projects)
        .set({ desiredDeploymentId: f.deploymentId })
        .where(eq(schema.projects.id, f.projectId));
      const env = {
        HYPERDRIVE: { connectionString: inject("databaseUrl") },
        VIBEEASY_APPS_DOMAIN: "apps.example.invalid",
      } as Env;
      const app = new Hono<AppBindings>();
      app.use("*", async (c, next) => {
        c.set("actor" as never, f.actor as never);
        await next();
      });
      app.onError((error) => restError(error));
      app.route("/v1/projects", createDeploymentsHttp());
      const production = await (
        await app.request(
          `/v1/projects/${f.publicId}/production`,
          undefined,
          env,
        )
      ).json();
      expect(production).toEqual(
        await f.service.production(f.actor, f.publicId),
      );
      const mcp = createMcpHandler(
        () => {
          const server = new McpServer({
            name: "deployment-observation",
            version: "1",
          });
          registerDeploymentsMcpTools(
            server,
            f.service,
            f.actor,
            createMcpToolRunner(new Set(["projects:read"]), {
              capture: vi.fn(),
            } as never),
          );
          return server;
        },
        { legacy: "stateless" },
      );
      client = new Client(
        { name: "observer", version: "1" },
        {
          versionNegotiation: {
            mode: mode === "legacy" ? "legacy" : { pin: "2026-07-28" },
          },
        },
      );
      await client.connect(
        new StreamableHTTPClientTransport(new URL("http://localhost/mcp"), {
          fetch: (input, init) => mcp.fetch(new Request(input, init)),
        }),
      );
      const tools = (await client.listTools()).tools;
      expect(tools.map((tool) => tool.name).sort()).toEqual([
        "deployments.cancel",
        "deployments.inspect",
        "deployments.list",
        "deployments.retry",
        "production.inspect",
      ]);
      for (const tool of tools.filter(
        (tool) =>
          !["deployments.retry", "deployments.cancel"].includes(tool.name),
      ))
        expect(tool.annotations).toMatchObject({
          readOnlyHint: true,
          idempotentHint: true,
          openWorldHint: false,
        });
      const current = await client.callTool({
        name: "production.inspect",
        arguments: { project_id: f.publicId },
      });
      expect(current.structuredContent).toEqual(production);
      const text = current.content
        .filter((item) => item.type === "text")
        .map((item) => item.text)
        .join("\n");
      expect(text).toContain("current: none");
      const id = text.match(/deployment_id: (dep_[a-z0-9]{26})/)?.[1];
      expect(id).toBe(formatDeploymentId(f.deploymentId));
      const inspected = await client.callTool({
        name: "deployments.inspect",
        arguments: { project_id: f.publicId, deployment_id: id },
      });
      expect(
        DeploymentResourceSchema.parse(inspected.structuredContent).status,
      ).toBe("queued");
      const rest = await app.request(
        `/v1/projects/${f.publicId}/deployments/${id}`,
        undefined,
        env,
      );
      expect(await rest.json()).toEqual(inspected.structuredContent);
      await f.release();
      const listed = await client.callTool({
        name: "deployments.list",
        arguments: { project_id: f.publicId, limit: 1 },
      });
      const listText = listed.content
        .filter((item) => item.type === "text")
        .map((item) => item.text)
        .join("\n");
      const cursor = listText.match(/next_cursor: ([^\s]+)/)?.[1];
      expect(cursor).toBeTruthy();
      const next = await client.callTool({
        name: "deployments.list",
        arguments: { project_id: f.publicId, limit: 1, cursor },
      });
      expect(
        DeploymentsListResultSchema.parse(next.structuredContent).deployments[0]
          ?.id,
      ).toBe(formatDeploymentId(f.deploymentId));
      const bad = await app.request(
        `/v1/projects/${f.publicId}/deployments?limit=101`,
        undefined,
        env,
      );
      expect(bad.status).toBe(400);
      expect(
        (
          await app.request(
            `/v1/projects/${f.publicId}/deploy`,
            { method: "POST" },
            env,
          )
        ).status,
      ).toBe(404);
      await f.db
        .delete(schema.workspaceMembers)
        .where(eq(schema.workspaceMembers.userId, f.actor.userId));
      expect(
        (
          await app.request(
            `/v1/projects/${f.publicId}/production`,
            undefined,
            env,
          )
        ).status,
      ).toBe(404);
      const denied = await client.callTool({
        name: "production.inspect",
        arguments: { project_id: f.publicId },
      });
      expect(denied.isError).toBe(true);
    } finally {
      await client?.close();
      await f.cleanup();
    }
  },
);

it("returns one consistent snapshot when activation commits between authorization and mapping", async () => {
  const f = await observationFixture();
  const writerHandle = await createConnectedDatabase(inject("databaseUrl"));
  const writer = writerHandle.db;
  try {
    await f.db
      .update(schema.deployments)
      .set({ status: "succeeded" })
      .where(eq(schema.deployments.id, f.deploymentId));
    const next = await f.release("queued");
    await f.db
      .update(schema.projects)
      .set({ activeDeploymentId: f.deploymentId, desiredDeploymentId: next })
      .where(eq(schema.projects.id, f.projectId));
    const original = ProjectsService.prototype.getAuthorizedProject;
    vi.spyOn(
      ProjectsService.prototype,
      "getAuthorizedProject",
    ).mockImplementationOnce(async function (...args) {
      const authorized = await original.apply(this, args);
      await writer.transaction(async (tx) => {
        await tx
          .update(schema.deployments)
          .set({ status: "succeeded" })
          .where(eq(schema.deployments.id, next));
        await tx
          .update(schema.projects)
          .set({ activeDeploymentId: next })
          .where(eq(schema.projects.id, f.projectId));
      });
      return authorized;
    });
    const result = await f.service.production(f.actor, f.publicId);
    expect(result.current?.id).toBe(formatDeploymentId(f.deploymentId));
    expect(result.desired?.status).toBe("queued");
    const fresh = await f.service.production(f.actor, f.publicId);
    expect(fresh.current?.id).toBe(formatDeploymentId(next));
    expect(fresh.desired?.status).toBe("succeeded");
  } finally {
    await writerHandle.close();
    await f.cleanup();
  }
});

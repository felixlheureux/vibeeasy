import {
  DeploymentResourceSchema,
  newUuidV7,
  ProductionResourceSchema,
  parseId,
  productionApplicationUrl,
} from "@vibeeasy/contracts";
import { describe, expect, it } from "vitest";
import { cloudTestConfig } from "./config.js";
import { CloudAcceptanceWorld, createRunId } from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
import { CloudOAuthFlow } from "./oauth.js";
import { createDashboardProject } from "./project-creation.js";
import { ProductionReleaseFixture } from "./providers/production-release.js";
import { ToolResponseLoss } from "./response-loss.js";

const config = cloudTestConfig();
const releaseMs = 600_000;
const convergenceMs = 120_000;

function text(result: Record<string, unknown>, key: string): string {
  if (typeof result[key] !== "string")
    throw new Error(`PRODUCT: missing ${key}`);
  return result[key];
}

// SQL/client/provider exceptions may carry source, credentials or provider IDs.
// Only fixture-authored diagnostics and bounded product assertions reach Vitest.
function safeFailure(error: unknown): Error {
  if (error instanceof Error) {
    if (
      /^(PREFLIGHT|PROVIDER_ASSERTION|FIXTURE|CLEANUP|SAFETY|PRODUCT):/.test(
        error.message,
      )
    )
      return new Error(error.message.slice(0, 512));
    if (error.name === "AssertionError") return error;
    if (
      ["TimeoutError", "AbortError", "TypeError", "McpError"].includes(
        error.name,
      )
    ) {
      const location =
        error.stack?.match(
          /(?:production-release\.cloud\.test|production-release|cloudflare)\.ts:\d+:\d+/,
        )?.[0] ?? "unknown";
      const cause = error.cause as { code?: unknown } | undefined;
      const code =
        typeof cause?.code === "string" &&
        /^(?:UND_ERR_[A-Z_]+|E[A-Z]+)$/.test(cause.code)
          ? cause.code
          : "unknown";
      return new Error(
        `CLOUD_RELEASE: external ${error.name} (${code}, ${location}); details withheld`,
      );
    }
  }
  return new Error(
    "CLOUD_RELEASE: external operation failed; details withheld",
  );
}

describe("hosted automatic production release", () => {
  it("releases exact checkpoints, preserves production through supersession/failure, and retries the same release after response loss", async () => {
    const runId = createRunId();
    const release = new ProductionReleaseFixture(config);
    await release.connect();
    const world: CloudAcceptanceWorld = new CloudAcceptanceWorld(
      config,
      runId,
      (id) => release.cleanupProject(id, world.cloudflare),
    );
    const projects: { publicId: string; internalId: string }[] = [];
    let phase = "preflight";
    let primary: unknown;
    let projectCreationUnknown = false;
    const cleanupFailures: unknown[] = [];
    const report = (name: string) => {
      phase = name;
      console.info(
        "CLOUD_RELEASE_PHASE",
        JSON.stringify({ runId, phase, projectId: projects[0]?.publicId }),
      );
    };
    try {
      report("deployment provider preflight");
      await release.preflight();
      await world.cloudflare.verifyNativeTarget();
      report("build control fixture setup");
      await release.createControl(runId);
      // Account scheduling readiness is observed; no fixed propagation sleep.
      await expect
        .poll(
          async () => {
            try {
              await release.control("a", "release");
              return true;
            } catch {
              return false;
            }
          },
          { timeout: 30_000, interval: 500 },
        )
        .toBe(true);
      report("public OAuth and MCP authorization");
      const oauth = await CloudOAuthFlow.create(
        config.authUrl,
        runId,
        world.postgres,
        (email) => {
          world.userEmail = email;
        },
      );
      world.workspaceId = (
        await world.postgres.personalWorkspace(oauth.email)
      ).internalId;
      const responseLoss = new ToolResponseLoss();
      world.client = await CloudMcpClient.authorize(
        config.platformUrl,
        oauth,
        responseLoss.fetch,
      );
      const client = world.client;
      const tools = await client.listTools();
      expect(tools.some((t) => t.name === "deployments.retry")).toBe(true);
      const create = async (name: string) => {
        projectCreationUnknown = true;
        const publicId = text(
          await createDashboardProject(
            config.platformUrl,
            oauth.identity().sessionCookie,
            {
              name: `${name} ${runId}`,
            },
          ),
          "id",
        );
        const owned = { publicId, internalId: parseId("project", publicId) };
        projects.push(owned);
        projectCreationUnknown = false;
        await release.recordProjects(projects.map((p) => p.internalId));
        return owned;
      };
      report("public Project creation");
      const project = await create("Release acceptance");
      world.projectId = project.internalId;
      const read = async (id: string, path: string) =>
        text(
          await client.callTool("workspace.read", { project_id: id, path }),
          "content",
        );
      const write = async (id: string, path: string, content: string) =>
        client.callTool("workspace.write", { project_id: id, path, content });
      const exec = async (id: string, argv: string[]) => {
        const result = await client.callTool("workspace.exec", {
          project_id: id,
          argv,
        });
        expect(result.execution_outcome).toBe("completed");
        expect(result.exit_code).toBe(0);
        return text(result, "stdout");
      };
      const production = async (id = project.publicId) =>
        ProductionResourceSchema.parse(
          await client.callTool("production.inspect", { project_id: id }),
        );
      const inspect = async (deploymentId: string, id = project.publicId) =>
        DeploymentResourceSchema.parse(
          await client.callTool("deployments.inspect", {
            project_id: id,
            deployment_id: deploymentId,
          }),
        );
      const waitStatus = async (
        deploymentId: string,
        status: string,
        id = project.publicId,
      ) => {
        await expect
          .poll(async () => (await inspect(deploymentId, id)).status, {
            timeout: releaseMs,
            interval: 1000,
          })
          .toMatch(/^(succeeded|failed|cancelled|superseded|reconciling)$/);
        const settled = await inspect(deploymentId, id);
        expect(settled.status).toBe(status);
        return settled;
      };
      const checkpoint = async (id = project.publicId) => {
        await client.callTool("workspace.checkpoint", {
          project_id: id,
          message: `Release acceptance ${runId}`,
        });
        const observed = await production(id);
        if (!observed.desired)
          throw new Error(
            "PRODUCT: explicit checkpoint has no desired deployment",
          );
        return observed.desired;
      };
      report("Project workspace hydration");
      await client.callTool("workspace.ensure", {
        start_development_process: true,
        project_id: project.publicId,
      });
      const vite = await read(project.publicId, "vite.config.ts");
      const server = await read(project.publicId, "src/server/index.ts");
      const source = async (id: string, slot: string, marker: string) => {
        await write(
          id,
          "vite.config.ts",
          release.buildPlugin(slot) +
            vite.replace("plugins: [", "plugins: [acceptanceBarrier,"),
        );
        await write(
          id,
          "src/server/index.ts",
          (slot === "d"
            ? server.replace(
                'app.get("/health", (c) => c.json({ status: "ok" }));',
                release.healthHandler("d-health"),
              )
            : server
          ).replace(
            "export default app;",
            `
app.get('/api/acceptance', async c => {
  const result = await c.env.DB.prepare('SELECT text FROM notes ORDER BY id LIMIT 10').all();
  return c.json({ marker: ${JSON.stringify(marker)}, rows: result.results.map(row => row.text) });
});
app.post('/api/acceptance', async c => {
  await c.env.DB.prepare('INSERT INTO notes(text) VALUES (?)').bind(${JSON.stringify(`PRODUCTION_${runId}`)}).run();
  return c.json({ written: true });
});
export default app;`,
          ),
        );
      };
      const response = async (url: string, method = "GET") => {
        const res = await fetch(`${url}/api/acceptance`, {
          method,
          signal: AbortSignal.timeout(15_000),
          redirect: "manual",
        });
        if (!res.ok) {
          await res.body?.cancel();
          return null;
        }
        // The fixture response is bounded by its ten-row query; bound wire too.
        const { publicationBytes } = await import(
          "../../apps/platform/src/deployments/publication.js"
        );
        return JSON.parse(
          new TextDecoder().decode(
            await publicationBytes(res.body, 4096, AbortSignal.timeout(15_000)),
          ),
        ) as { marker?: string; rows?: string[]; written?: boolean };
      };
      report("automatic safety checkpoint");
      await source(project.publicId, "a", `A_${runId}`);
      report("development D1 fixture row");
      await exec(project.publicId, [
        "pnpm",
        "exec",
        "wrangler",
        "d1",
        "execute",
        "DB",
        "--local",
        "--persist-to=/workspace/.vibeeasy/d1",
        `--command=INSERT INTO notes(text) VALUES ('DEVELOPMENT_${runId}')`,
      ]);
      report("automatic safety checkpoint maintenance RPC");
      expect(
        await world.cloudflare.safetyCheckpoint(
          project.internalId,
          newUuidV7(),
        ),
      ).toMatchObject({ outcome: "checkpointed" });
      report("automatic safety checkpoint durable evidence");
      const safety = await world.postgres.currentDevelopmentCheckpoint(
        project.internalId,
      );
      expect(safety.checkpoint.reason).toBe("automatic");
      const empty = await release.inventory(project.internalId);
      expect(
        empty.releases.length +
          empty.candidates.length +
          empty.databases.length +
          empty.artifacts.length,
      ).toBe(0);
      expect((await production()).latest).toBeNull();

      report("first automatic release and persistent production D1");
      const a = await checkpoint();
      await waitStatus(a.id, "succeeded");
      const activeA = await production();
      expect(activeA.current?.id).toBe(a.id);
      if (!activeA.production_url)
        throw new Error("PRODUCT: production URL missing");
      const url = activeA.production_url;
      expect(url).toBe(
        productionApplicationUrl(project.publicId, "apps.vibeeasy.dev"),
      );
      await expect
        .poll(async () => (await response(url))?.marker, {
          timeout: convergenceMs,
          interval: 1000,
        })
        .toBe(`A_${runId}`);
      const live = await fetch(url, {
        signal: AbortSignal.timeout(15_000),
        redirect: "manual",
      });
      expect(live.status).toBe(200);
      const html = await live.text();
      expect(html).toContain("<html");
      const asset = html.match(/src="([^" ]+\.js)"/)?.[1];
      if (!asset)
        throw new Error("PRODUCT: Live HTML has no application script");
      const assetResponse = await fetch(new URL(asset, url), {
        signal: AbortSignal.timeout(15_000),
      });
      expect(assetResponse.status).toBe(200);
      await assetResponse.body?.cancel();

      expect((await response(url))?.rows?.length).toBe(0);
      expect((await response(url, "POST"))?.written).toBe(true);
      expect((await response(url))?.rows?.[0]).toBe(`PRODUCTION_${runId}`);
      const first = await release.inventory(project.internalId);
      expect(first.databases.length).toBe(1);
      expect(first.candidates.length).toBe(1);
      expect(
        first.artifacts[0]?.checkpointId ===
          (
            await world.postgres.currentDevelopmentCheckpoint(
              project.internalId,
            )
          ).checkpoint.id,
      ).toBe(true);
      expect(
        first.candidates[0]?.databaseId === first.databases[0]?.providerId,
      ).toBe(true);

      report("hosted global queue and latest-wins supersession");
      const blocker = await create("Queue hold");
      await source(blocker.publicId, "blocker", `HOLD_${runId}`);
      await release.control("blocker", "hold");
      const hold = await checkpoint(blocker.publicId);
      await expect
        .poll(async () => (await release.control("blocker"))?.visits ?? 0, {
          timeout: releaseMs,
          interval: 500,
        })
        .toBeGreaterThan(0);
      expect(
        (await release.execution(parseId("deployment", hold.id)))?.status,
      ).toBe("running");
      await source(project.publicId, "b", `B_${runId}`);
      await release.control("b", "release");
      const b = await checkpoint();
      await expect
        .poll(
          async () =>
            (await release.execution(parseId("deployment", b.id)))?.status,
          { timeout: 30_000, interval: 500 },
        )
        .toBe("queued");
      expect((await inspect(b.id)).status).toBe("queued");
      expect(
        (await inspect(b.id)).steps.every((s) => s.status === "pending"),
      ).toBe(true);
      await source(project.publicId, "c", `C_${runId}`);
      await release.control("c", "fail");
      const c = await checkpoint();
      expect(
        (await release.execution(parseId("deployment", hold.id)))?.status,
      ).toBe("running");
      expect(
        (await release.execution(parseId("deployment", c.id)))?.status,
      ).toBe("queued");
      expect((await inspect(b.id)).status).toBe("superseded");
      expect(
        (await release.inventory(project.internalId)).candidates.length,
      ).toBe(1);
      expect((await production()).current?.id).toBe(a.id);
      await release.control("blocker", "fail");
      await waitStatus(hold.id, "failed", blocker.publicId);
      await waitStatus(c.id, "failed");
      expect((await production()).current?.id).toBe(a.id);
      expect((await response(url))?.marker).toBe(`A_${runId}`);
      expect((await response(url))?.rows?.[0]).toBe(`PRODUCTION_${runId}`);
      expect(
        (await release.inventory(project.internalId)).activations.length,
      ).toBe(1);

      report("lost durable checkpoint response and same-deployment retry");
      await source(project.publicId, "d", `D_${runId}`);
      // A failed read-only candidate health check is explicitly safe to retry.
      await release.control("d", "release");
      await release.control("d-health", "fail");
      // The SDK sees a transport failure after the actual HTTP result completes.
      // Recover by observation without another checkpoint/restart request.
      responseLoss.arm("workspace.checkpoint");
      await expect(
        client.callTool("workspace.checkpoint", {
          project_id: project.publicId,
          message: `Response loss ${runId}`,
        }),
      ).rejects.toThrow("acceptance_response_lost");
      expect(responseLoss.requests).toBe(1);
      const d = (await production()).desired;
      if (!d)
        throw new Error("PRODUCT: lost checkpoint response has no deployment");
      await waitStatus(d.id, "failed");
      const dCheckpoint = (
        await world.postgres.currentDevelopmentCheckpoint(project.internalId)
      ).checkpoint.id;
      await source(project.publicId, "dirty", `UNCK_${runId}`);
      await release.control("d-health", "release");
      responseLoss.arm("deployments.retry");
      await expect(
        client.callTool("deployments.retry", {
          project_id: project.publicId,
          deployment_id: d.id,
        }),
      ).rejects.toThrow("acceptance_response_lost");
      expect(responseLoss.requests).toBe(1);
      await waitStatus(d.id, "succeeded");
      expect((await production()).current?.id).toBe(d.id);
      expect((await production()).production_url).toBe(url);
      await expect
        .poll(async () => (await response(url))?.marker, {
          timeout: convergenceMs,
          interval: 1000,
        })
        .toBe(`D_${runId}`);
      expect((await response(url))?.rows?.[0]).toBe(`PRODUCTION_${runId}`);
      const final = await release.inventory(project.internalId);
      expect(
        final.releases.find((r) => r.id === parseId("deployment", d.id))
          ?.sourceCheckpointId === dCheckpoint,
      ).toBe(true);
      expect(final.releases.length).toBe(4);
      expect(
        final.databases[0]?.providerId === first.databases[0]?.providerId,
      ).toBe(true);
      expect(final.candidates.length).toBe(2);
      expect(final.activations.length).toBe(2);
      await expect
        .poll(
          async () => {
            const route = await release.route(project.internalId);
            return route?.deployment;
          },
          { timeout: convergenceMs, interval: 1000 },
        )
        .toBe(d.id);
      console.info(
        "CLOUD_RELEASE_ACCEPTANCE",
        JSON.stringify({
          runId,
          projectId: project.publicId,
          firstDeploymentId: a.id,
          lastDeploymentId: d.id,
          passed: true,
        }),
      );
    } catch (error) {
      primary = safeFailure(error);
      console.error(
        "CLOUD_RELEASE_FAILURE",
        JSON.stringify({ runId, phase, projectId: projects[0]?.publicId }),
      );
    } finally {
      const attempt = async (action: () => Promise<void>) => {
        try {
          await action();
        } catch (error) {
          cleanupFailures.push(safeFailure(error));
        }
      };
      if (projects.length)
        await attempt(async () => {
          await release.control("blocker", "fail");
        });
      // All real builds settle before provider records disappear. Unknown/live
      // effects fail cleanup and retain PostgreSQL plus the private receipt.
      for (const project of projects) {
        await attempt(async () => {
          const inventory = await release.inventory(project.internalId);
          for (const deployment of inventory.releases) {
            await expect
              .poll(
                async () =>
                  (await release.execution(deployment.id))?.status ?? "absent",
                { timeout: releaseMs, interval: 1000 },
              )
              .toMatch(/^(complete|errored|terminated|absent)$/);
          }
          await world.cloudflare.cleanup(project.internalId);
          await world.postgres.cleanup({ projectId: project.internalId });
        });
      }
      await attempt(() => world.browser.close());
      await attempt(async () => {
        await world.client?.close();
      });
      if (projectCreationUnknown)
        cleanupFailures.push(
          new Error(
            "CLEANUP: Project creation response unknown; owner retained",
          ),
        );
      if (!cleanupFailures.length)
        await attempt(() =>
          world.postgres.cleanup({
            workspaceId: world.workspaceId,
            userEmail: world.userEmail,
          }),
        );
      await attempt(() => release.closeControl());
      await attempt(() => world.postgres.close());
      await attempt(() => release.close());
      console.info(
        "CLOUD_RELEASE_CLEANUP",
        JSON.stringify({
          runId,
          verified: cleanupFailures.length === 0,
          failures: cleanupFailures.length,
        }),
      );
    }
    if (cleanupFailures.length)
      throw new AggregateError(
        primary ? [primary, ...cleanupFailures] : cleanupFailures,
        "CLEANUP: release acceptance retained unresolved ownership",
      );
    if (primary) throw primary;
  });
});

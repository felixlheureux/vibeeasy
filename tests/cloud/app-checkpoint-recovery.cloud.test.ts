import { randomBytes } from "node:crypto";
import {
  ProductionResourceSchema,
  ProjectResourceSchema,
  parseId,
} from "@vibeeasy/contracts";
import { schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  APP_INITIAL_SHA,
  APP_SOURCE_REF,
  APP_VERSION_ID,
} from "../../apps/platform/src/projects/templates/registry.js";
import { cloudTestConfig } from "./config.js";
import { CloudAcceptanceWorld } from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
import { CloudOAuthFlow } from "./oauth.js";
import { createDashboardProject } from "./project-creation.js";
import { ProductionReleaseFixture } from "./providers/production-release.js";
import { cleanupAcceptance, failureEvidence } from "./release-acceptance.js";

const config = cloudTestConfig();
describe("hosted App checkpoint after physical recovery", () => {
  it("checkpoints a server edit after physical recovery and warm ensure", async () => {
    const runId = `e2e-${randomBytes(6).toString("hex")}`;
    const release = new ProductionReleaseFixture(config);
    await release.connect();
    const world: CloudAcceptanceWorld = new CloudAcceptanceWorld(
      config,
      runId,
      (id) => release.cleanupProject(id, world.cloudflare),
    );
    const projects: { id: string; internalId: string }[] = [];
    let creationUnknown = false;
    let phase = "preflight";
    let primary: unknown;
    let cleanupFailures: unknown[] = [];
    const report = (value: string) => {
      phase = value;
      console.info(
        "APP_AUTH_PHASE",
        JSON.stringify({ runId, phase, projectId: projects[0]?.id }),
      );
    };
    try {
      await release.preflight();
      const catalog = await release.db.query.projectTemplateVersions.findFirst({
        where: eq(schema.projectTemplateVersions.id, APP_VERSION_ID),
      });
      expect(catalog?.sourceRef).toBe(APP_SOURCE_REF);
      await world.cloudflare.verifyNativeTarget();
      report("public fresh App create");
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
      world.client = await CloudMcpClient.authorize(config.platformUrl, oauth);
      const client = world.client;
      expect(
        (await client.listTools()).some((tool) =>
          tool.name.includes("accounts"),
        ),
      ).toBe(false);
      creationUnknown = true;
      const resource = ProjectResourceSchema.parse(
        await createDashboardProject(
          config.platformUrl,
          oauth.identity().sessionCookie,
          {
            name: `Authentication ${runId}`,
            template: "app",
          },
        ),
      );
      const project = {
        id: resource.id,
        internalId: parseId("project", resource.id),
      };
      projects.push(project);
      creationUnknown = false;
      world.projectId = project.internalId;
      await release.recordProjects([project.internalId]);
      const call = (name: string, args: Record<string, unknown> = {}) =>
        client.callTool(name, { project_id: project.id, ...args });
      const read = async (path: string) => {
        const result = await call("workspace.read", { path });
        if (typeof result.content !== "string")
          throw new Error("PRODUCT: missing source");
        return result.content;
      };
      const write = (path: string, content: string) =>
        call("workspace.write", { path, content });
      const production = async () =>
        ProductionResourceSchema.parse(await call("production.inspect"));
      const save = async () => {
        await call("workspace.checkpoint", {
          message: `App authentication ${runId}`,
        });
        const desired = (await production()).desired;
        if (!desired)
          throw new Error("PRODUCT: checkpoint did not request release");
        return desired.id;
      };
      report("exact App startup");
      await call("workspace.ensure", { start_development_process: true });
      const git = await call("workspace.exec", {
        argv: ["git", "rev-parse", "HEAD"],
      });
      expect(
        typeof git.stdout === "string" && git.stdout.trim() === APP_INITIAL_SHA,
      ).toBe(true);
      report("first checkpoint and managed role resume");
      const firstId = await save();
      report("physical recovery");
      await world.cloudflare.destroyPhysicalState(project.internalId);
      await call("workspace.ensure", { start_development_process: true });
      await call("workspace.ensure", { start_development_process: true });
      report("server source edit then recovered second checkpoint");
      const server = await read("src/server/index.ts");
      expect(server.includes("app.onError(appErrorHandler);")).toBe(true);
      await write(
        "src/server/index.ts",
        server.replace(
          "app.onError(appErrorHandler);",
          `app.onError(appErrorHandler);
app.use("*", async (c, next) => { await next(); c.header("X-Acceptance-Revision", "${runId}"); });`,
        ),
      );
      expect(await save()).not.toBe(firstId);
      console.info(
        "APP_CHECKPOINT_RECOVERY_ACCEPTANCE",
        JSON.stringify({ runId, projectId: project.id, passed: true }),
      );
    } catch (error) {
      primary = error;
      console.error(
        "APP_AUTH_FAILURE",
        JSON.stringify({
          runId,
          phase,
          projectId: projects[0]?.id,
          ...failureEvidence(error),
        }),
      );
    } finally {
      cleanupFailures = await cleanupAcceptance(
        world,
        release,
        projects,
        creationUnknown,
      );
    }
    if (cleanupFailures.length)
      throw new AggregateError(
        cleanupFailures,
        "CLEANUP: App authentication ownership unresolved",
      );
    // Suppress Playwright/Vitest raw error rendering: it may include credentials
    // in locator call logs or comparisons. Only fixed phase/IDs go to diagnostics.
    if (primary)
      throw new Error(
        `APP_AUTH: failed at ${phase}; private error details withheld`,
      );
  });
});

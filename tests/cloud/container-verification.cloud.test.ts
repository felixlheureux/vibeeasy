import { randomBytes } from "node:crypto";
import { getEnvironmentConfig } from "@vibeeasy/config";
import { parseProjectId } from "@vibeeasy/contracts";
import { describe, expect, it } from "vitest";
import { APP_INITIAL_SHA } from "../../apps/platform/src/projects/templates/registry.js";
import { cloudTestConfig } from "./config.js";
import { CloudAcceptanceWorld } from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
import { nativeAppAuthScript } from "./native-app-auth.js";
import { verifyNativeScript } from "./native-verification.js";
import { CloudOAuthFlow } from "./oauth.js";
import { createDashboardProject } from "./project-creation.js";
import { ProductionReleaseFixture } from "./providers/production-release.js";
import { SourceControlFixture } from "./providers/source-control.js";

const config = cloudTestConfig();
const _dashboard = getEnvironmentConfig("development").dashboardUrl;

describe("hosted container verification and passive workspace lifecycle", () => {
  it("authenticates a native App session and retains protected Working notes", async () => {
    const privateValues: string[] = [];
    await CloudAcceptanceWorld.run(
      config,
      async (world) => {
        await world.cloudflare.verifyNativeTarget();
        const oauth = await CloudOAuthFlow.create(
          config.authUrl,
          world.runId,
          world.postgres,
          (email) => {
            world.userEmail = email;
          },
        );
        world.workspaceId = (
          await world.postgres.personalWorkspace(oauth.email)
        ).internalId;
        world.client = await CloudMcpClient.authorize(
          config.platformUrl,
          oauth,
        );
        const identity = oauth.identity();
        privateValues.push(
          identity.password,
          identity.sessionCookie,
          identity.accessToken,
        );
        const created = await createDashboardProject(
          config.platformUrl,
          identity.sessionCookie,
          { name: `Native App ${world.runId}`, template: "app" },
        );
        world.projectId = parseProjectId(created.id);
        await world.client.callTool("workspace.ensure", {
          project_id: created.id,
          start_development_process: true,
        });
        const user = {
          email: `${world.runId}@fixture.invalid`,
          password: randomBytes(24).toString("base64url"),
        };
        privateValues.push(user.password);
        await verifyNativeScript(
          world.client,
          created.id,
          nativeAppAuthScript(user, `Native Working ${world.runId}`),
        );
      },
      undefined,
      { customSecrets: privateValues },
    );
  });
  it("starts only on explicit agent intent, reuses the local App/D1 role and keeps cold observation passive", async () => {
    const privateValues: string[] = [];
    const runId = `e2e-${randomBytes(6).toString("hex")}`;
    const release = new ProductionReleaseFixture(config);
    await release.connect();
    const control = new SourceControlFixture(
      release,
      config.cloudflare.platformServiceName,
    );
    try {
      await release.preflight();
      await CloudAcceptanceWorld.run(
        config,
        async (world) => {
          await world.cloudflare.verifyNativeTarget();
          const oauth = await CloudOAuthFlow.create(
            config.authUrl,
            world.runId,
            world.postgres,
            (email) => {
              world.userEmail = email;
            },
          );
          world.workspaceId = (
            await world.postgres.personalWorkspace(oauth.email)
          ).internalId;
          world.client = await CloudMcpClient.authorize(
            config.platformUrl,
            oauth,
          );
          const client = world.client;
          const identity = oauth.identity();
          privateValues.push(
            identity.password,
            identity.sessionCookie,
            identity.accessToken,
          );
          const created = await createDashboardProject(
            config.platformUrl,
            identity.sessionCookie,
            {
              name: `Container verification ${world.runId}`,
              template: "app",
            },
          );
          const projectId = created.id;
          world.projectId = parseProjectId(projectId);
          await release.recordProjects([world.projectId]);
          await control.create(world.projectId, runId, world.cloudflare);
          const selection = { project_id: projectId };
          const call = (name: string, input: Record<string, unknown> = {}) =>
            client.callTool(name, { ...selection, ...input });
          const prepared = await call("workspace.ensure");
          expect(prepared).toMatchObject({
            workspace: { status: "ready" },
            development_process: { status: "not_running" },
          });
          const git = await call("workspace.exec", {
            argv: ["git", "rev-parse", "HEAD"],
          });
          expect(git).toMatchObject({
            execution_outcome: "completed",
            exit_code: 0,
          });
          expect(String(git.stdout).trim()).toBe(APP_INITIAL_SHA);
          expect(
            await world.postgres.developmentCheckpointCount(world.projectId),
          ).toBe(0);

          // Status observations stay passive; only explicit agent startup creates a role.
          expect(await call("workspace.processes")).toEqual({ processes: [] });
          await call("workspace.ensure", { start_development_process: true });
          const processes = await call("workspace.processes");
          expect((processes.processes as unknown[]).length).toBe(1);
          const user = {
            email: `${world.runId}@fixture.invalid`,
            password: randomBytes(24).toString("base64url"),
          };
          privateValues.push(user.password);
          await verifyNativeScript(
            client,
            projectId,
            nativeAppAuthScript(user, `Native Working ${world.runId}`),
          );
          await call("workspace.ensure", { start_development_process: true });
          expect(await call("workspace.processes")).toEqual(processes);
          const before = await world.cloudflare.inspectDiagnostics(
            world.projectId,
          );
          expect(before.error).toBeUndefined();
          await world.cloudflare.destroyPhysicalState(world.projectId);
          const inactive = await world.cloudflare.sourceControl("inspect");
          expect(inactive.compute.status).toBe("cold");
          expect(inactive.generation).toBeNull();
          expect(inactive.destruction).toMatchObject({
            purpose: "owned_test_reset",
          });
          expect(await call("workspace.status")).toMatchObject({
            workspace: { status: "cold" },
          });
          const after = await world.cloudflare.inspectDiagnostics(
            world.projectId,
          );
          expect(after.error).toBeUndefined();
          expect(after.matchedInstance?.durableObjectId).toBe(
            before.matchedInstance?.durableObjectId,
          );
          expect(
            after.instances?.some((instance) => instance.state === "running"),
          ).toBe(false);
          expect(await world.cloudflare.sourceControl("inspect")).toEqual(
            inactive,
          );
          expect(
            await world.postgres.developmentCheckpointCount(world.projectId),
          ).toBe(0);
          expect(await call("production.inspect")).toMatchObject({
            current: null,
            desired: null,
          });
        },
        runId,
        { customSecrets: privateValues },
      );
    } finally {
      try {
        await control.close();
        await release.discardReceipt();
      } finally {
        await release.close();
      }
    }
  });
});

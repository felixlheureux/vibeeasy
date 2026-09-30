import { describe, expect, it } from "vitest";
import { parseId } from "../../packages/contracts/src/index.js";
import { cloudTestConfig } from "./config.js";
import { CloudAcceptanceWorld, createRunId } from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
import { CloudOAuthFlow } from "./oauth.js";
import { GitHubRepositoryFixture } from "./providers/github.js";

const config = cloudTestConfig();

describe("real-cloud cold Project workspace ensure", () => {
  it("ensures three fresh Projects and reconstructs Git source after each physical reset", async () => {
    for (let freshProject = 1; freshProject <= 3; freshProject++) {
      const runId = createRunId();
      await CloudAcceptanceWorld.run(
        config,
        async (world) => {
          const oauth = await CloudOAuthFlow.create(config.authUrl, runId);
          world.client = await CloudMcpClient.authorize(
            config.platformUrl,
            oauth,
          );
          const identity = oauth.identity();
          world.userEmail = identity.email;
          const ownership = await world.postgres.createPersonalWorkspace(
            identity.email,
            runId,
          );
          world.workspaceId = ownership.internalId;

          const created = await world.client.callTool("projects.create", {
            workspace_id: ownership.publicId,
            name: `Cold ensure ${runId}`,
            template: "starter",
            idempotency_key: crypto.randomUUID(),
          });
          const projectId = created.id;
          if (typeof projectId !== "string") {
            throw new Error("PRODUCT: Project creation returned no public ID");
          }
          world.projectId = parseId("project", projectId);
          world.github = await GitHubRepositoryFixture.connect(
            config.github,
            `project-${world.projectId}`,
          );
          const sourceSha = await world.github.branchSha();

          const first = await world.client.callTool("workspace.ensure", {
            project_id: projectId,
          });
          expect(first).toMatchObject({ workspace: { status: "ready" } });

          for (let cycle = 1; cycle <= 3; cycle++) {
            await world.cloudflare.destroyPhysicalState(world.projectId);

            const recovered = await world.client.callTool("workspace.ensure", {
              project_id: projectId,
            });
            expect(recovered).toMatchObject({ workspace: { status: "ready" } });
            const head = await world.client.callTool("workspace.exec", {
              project_id: projectId,
              argv: ["git", "-C", "/workspace/project", "rev-parse", "HEAD"],
            });
            expect(head).toMatchObject({ exit_code: 0, timed_out: false });
            expect(
              typeof head.stdout === "string" ? head.stdout.trim() : null,
            ).toBe(sourceSha);
          }
        },
        runId,
      );
    }
  }, 1_800_000);
});

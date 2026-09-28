import { describe, expect, it } from "vitest";
import { parseId } from "../../packages/contracts/src/index.js";
import { cloudTestConfig } from "./config.js";
import { CloudAcceptanceWorld, createRunId } from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
import { CloudOAuthFlow } from "./oauth.js";
import { GitHubRepositoryFixture } from "./providers/github.js";

const config = cloudTestConfig();

function field(result: Record<string, unknown>, name: string): string {
  const value = result[name];
  if (typeof value !== "string") {
    throw new Error(`PRODUCT: expected ${name} in structured MCP result`);
  }
  return value;
}

describe("real-cloud Git workspace recovery", () => {
  it("reconstructs a checkpointed Project after physical Sandbox destruction", async () => {
    const runId = createRunId();
    let phase = "authentication";
    let checkpointSha: string | undefined;
    try {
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
          const client = world.client;

          phase = "create Project";
          const created = await client.callTool("projects.create", {
            workspace_id: ownership.publicId,
            name: `Git recovery ${runId}`,
            template: "starter",
            idempotency_key: crypto.randomUUID(),
          });
          const projectId = field(created, "id");
          world.projectId = parseId("project", projectId);
          world.github = await GitHubRepositoryFixture.connect(
            config.github,
            `project-${world.projectId}`,
          );
          const initialSha = await world.github.branchSha();
          console.info(
            "CLOUD_GIT_RECOVERY",
            JSON.stringify({
              phase,
              runId,
              projectId,
              repository: world.github.fullName,
              initialSha,
            }),
          );

          const exec = async (argv: string[]): Promise<string> => {
            const result = await client.callTool("workspace.exec", {
              project_id: projectId,
              argv,
            });
            expect(result).toMatchObject({
              exit_code: 0,
              timed_out: false,
              execution_outcome: "completed",
            });
            return field(result, "stdout").trim();
          };
          const git = (args: string[]) =>
            exec(["git", "-C", "/workspace/project", ...args]);

          phase = "first ensure";
          const first = await client.callTool("workspace.ensure", {
            project_id: projectId,
          });
          expect(first).toMatchObject({ workspace: { status: "ready" } });
          expect(field(first, "preview_url")).toMatch(/^https:\/\//);
          expect(await git(["rev-parse", "HEAD"])).toBe(initialSha);
          const initialSource = field(
            await client.callTool("workspace.read", {
              project_id: projectId,
              path: "src/App.tsx",
            }),
            "content",
          );
          expect(initialSource).toContain("VIBEEASY_E2E_INITIAL");
          console.info(
            "CLOUD_GIT_RECOVERY",
            JSON.stringify({
              phase,
              runId,
              firstHead: initialSha,
              ready: true,
            }),
          );
          const marker = `VIBEEASY_CLOUD_RECOVERY_${runId.replaceAll("-", "_")}`;
          const source = initialSource.replace("VIBEEASY_E2E_INITIAL", marker);

          phase = "write and checkpoint";
          await client.callTool("workspace.write", {
            project_id: projectId,
            path: "src/App.tsx",
            content: source,
          });
          expect(
            await client.callTool("workspace.checkpoint", {
              project_id: projectId,
              message: `Git recovery ${runId}`,
            }),
          ).toEqual({ checkpointed: true });
          checkpointSha = await git(["rev-parse", "HEAD"]);
          expect(checkpointSha).toMatch(/^[0-9a-f]{40}$/);
          expect(checkpointSha).not.toBe(initialSha);
          expect(await world.github.branchSha()).toBe(checkpointSha);
          expect(
            await world.github.sourceAt(checkpointSha, "src/App.tsx"),
          ).toContain(marker);
          console.info(
            "CLOUD_GIT_RECOVERY",
            JSON.stringify({
              phase,
              runId,
              checkpointSha,
              remoteVerified: true,
            }),
          );

          phase = "destroy compute";
          const sentinel = `/tmp/vibeeasy-recovery-${runId}`;
          await exec(["touch", sentinel]);
          await world.cloudflare.destroyPhysicalState(world.projectId);

          phase = "re-ensure";
          const recovered = await client.callTool("workspace.ensure", {
            project_id: projectId,
          });
          expect(recovered).toMatchObject({ workspace: { status: "ready" } });
          expect(await git(["rev-parse", "HEAD"])).toBe(checkpointSha);
          expect(await git(["branch", "--show-current"])).toBe("vibeeasy/dev");
          expect(await git(["remote", "get-url", "origin"])).toBe(
            `http://github.com/${world.github.fullName}.git`,
          );
          expect(await git(["status", "--porcelain"])).toBe("");
          expect(
            field(
              await client.callTool("workspace.read", {
                project_id: projectId,
                path: "src/App.tsx",
              }),
              "content",
            ),
          ).toContain(marker);
          await exec(["test", "!", "-e", sentinel]);
          console.info(
            "CLOUD_GIT_RECOVERY",
            JSON.stringify({
              phase,
              runId,
              recoveredSha: checkpointSha,
              clean: true,
              sentinelAbsent: true,
            }),
          );

          phase = "local dev-server proof";
          // Prove the recovered dev server is actually serving the recovered
          // Project source on its canonical local port. This task does NOT
          // depend on public preview edge routing (Task 140 owns that).
          const devServerRoot = await exec([
            "curl",
            "--fail",
            "--silent",
            "--show-error",
            "--max-time",
            "10",
            "http://127.0.0.1:5173/",
          ]);
          expect(devServerRoot.length).toBeGreaterThan(0);

          // When the starter serves the module source, verify the unique
          // recovery marker is present in the transformed application code.
          const devServerSource = await exec([
            "curl",
            "--fail",
            "--silent",
            "--show-error",
            "--max-time",
            "10",
            "http://127.0.0.1:5173/src/App.tsx",
          ]);
          expect(devServerSource).toContain(marker);
          console.info(
            "CLOUD_GIT_RECOVERY",
            JSON.stringify({
              phase,
              runId,
              rootNonEmpty: true,
              markerInSource: true,
            }),
          );

          phase = "post-recovery write sanity";
          // Prove the reconstructed working tree remains writable.
          const sanityMarker = `VIBEEASY_POST_RECOVERY_${runId.replaceAll("-", "_")}`;
          const sanityPath = "src/sanity-check.txt";
          await client.callTool("workspace.write", {
            project_id: projectId,
            path: sanityPath,
            content: sanityMarker,
          });
          const readBack = field(
            await client.callTool("workspace.read", {
              project_id: projectId,
              path: sanityPath,
            }),
            "content",
          );
          expect(readBack.trim()).toBe(sanityMarker);
          console.info(
            "CLOUD_GIT_RECOVERY",
            JSON.stringify({ phase, runId, postRecoveryWriteOk: true }),
          );
        },
        runId,
      );
    } catch (error) {
      console.error(
        "CLOUD_GIT_RECOVERY_FAILURE",
        JSON.stringify({ runId, phase, checkpointSha }),
      );
      throw error;
    }
  });
});

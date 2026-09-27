import { describe, expect, it } from "vitest";
import { parseId } from "../../packages/contracts/src/index.js";
import { cloudTestConfig } from "./config.js";
import { CloudAcceptanceWorld, createRunId } from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
import { CloudOAuthFlow } from "./oauth.js";
import { GitHubRepositoryFixture } from "./providers/github.js";

const config = cloudTestConfig();
const runId = createRunId();
const trialCount = 5;

function field(value: Record<string, unknown>, name: string): string {
  const result = value[name];
  if (typeof result !== "string") throw new Error(`PRODUCT: missing ${name}`);
  return result;
}

function percentile(samples: number[], fraction: number): number {
  const sorted = [...samples].sort((a, b) => a - b);
  return sorted[Math.ceil(sorted.length * fraction) - 1] ?? 0;
}

describe("real-cloud workspace cold start", () => {
  it("restores a new Project, an exact checkpoint, and falls back after snapshot faults", async () => {
    await CloudAcceptanceWorld.run(config, async (world) => {
      const oauth = await CloudOAuthFlow.create(config.authUrl, runId);
      world.client = await CloudMcpClient.authorize(config.platformUrl, oauth);
      world.userEmail = oauth.identity().email;
      const workspace = await world.postgres.createPersonalWorkspace(
        world.userEmail,
        runId,
      );
      world.workspaceId = workspace.internalId;
      const client = world.client;
      const created = await client.callTool("projects.create", {
        workspace_id: workspace.publicId,
        name: `Cold start ${runId}`,
        idempotency_key: crypto.randomUUID(),
      });
      const projectId = field(created, "id");
      const internalProjectId = parseId("project", projectId);
      world.projectId = internalProjectId;
      world.github = await GitHubRepositoryFixture.connect(
        config.github,
        `project-${internalProjectId}`,
      );

      const bootId = async (): Promise<string> => {
        const result = await client.callTool("workspace.exec", {
          project_id: projectId,
          argv: ["cat", "/proc/sys/kernel/random/boot_id"],
        });
        expect(result).toMatchObject({ exit_code: 0, timed_out: false });
        const boot = field(result, "stdout").trim();
        expect(boot).toMatch(/^[0-9a-f-]{36}$/);
        return boot;
      };
      const assertSource = async (expectedSha: string, marker: string) => {
        const result = await client.callTool("workspace.exec", {
          project_id: projectId,
          argv: ["git", "-C", "/workspace/project", "rev-parse", "HEAD"],
        });
        expect(result).toMatchObject({ exit_code: 0, timed_out: false });
        expect(field(result, "stdout").trim()).toBe(expectedSha);
        const origin = await client.callTool("workspace.exec", {
          project_id: projectId,
          argv: [
            "git",
            "-C",
            "/workspace/project",
            "remote",
            "get-url",
            "origin",
          ],
        });
        expect(field(origin, "stdout").trim()).toBe(
          `http://github.com/${world.github?.fullName}.git`,
        );
        const source = await client.callTool("workspace.read", {
          project_id: projectId,
          path: "src/App.tsx",
        });
        expect(field(source, "content")).toContain(marker);
      };
      const ensure = async (expectedSha: string, marker: string) => {
        const started = performance.now();
        const result = await client.callTool("workspace.ensure", {
          project_id: projectId,
        });
        const elapsedMs = Math.round(performance.now() - started);
        expect(result).toMatchObject({ workspace: { status: "ready" } });
        await assertSource(expectedSha, marker);
        return {
          boot: await bootId(),
          elapsedMs,
        };
      };

      const originalSha = await world.github.branchSha();
      const first = await ensure(originalSha, "VIBEEASY_E2E_INITIAL");
      for (const binary of ["/usr/bin/squashfuse", "/usr/bin/fuse-overlayfs"]) {
        const probe = await client.callTool("workspace.exec", {
          project_id: projectId,
          argv: ["test", "-x", binary],
        });
        expect(probe, `deployed Sandbox image is missing ${binary}`).toMatchObject({
          exit_code: 0,
          timed_out: false,
        });
      }
      const source = await client.callTool("workspace.read", {
        project_id: projectId,
        path: "src/App.tsx",
      });
      const marker = `VIBEEASY_COLD_${crypto.randomUUID().replaceAll("-", "")}`;
      const changed = field(source, "content").replace(
        "VIBEEASY_E2E_INITIAL",
        marker,
      );
      expect(changed).not.toBe(field(source, "content"));
      await client.callTool("workspace.write", {
        project_id: projectId,
        path: "src/App.tsx",
        content: changed,
      });
      expect(
        await client.callTool("workspace.checkpoint", {
          project_id: projectId,
          message: `Cold start acceptance ${runId}`,
        }),
      ).toEqual({ checkpointed: true });
      const checkpointSha = await world.github.branchSha();
      expect(checkpointSha).not.toBe(originalSha);

      let previousBoot = first.boot;
      const sample = async (scenario: string) => {
        await world.cloudflare.destroyPhysicalState(internalProjectId);
        const recovered = await ensure(checkpointSha, marker);
        expect(recovered.boot).not.toBe(previousBoot);
        previousBoot = recovered.boot;
        console.info(
          "CLOUD_COLD_START_TRIAL",
          JSON.stringify({ scenario, elapsedMs: recovered.elapsedMs }),
        );
        return recovered.elapsedMs;
      };

      // A real checkpoint must have published exactly one acceleration candidate.
      const optimized: number[] = [];
      for (let i = 0; i < trialCount; i++) {
        optimized.push(await sample("project_snapshot"));
      }
      const baseline: number[] = [];
      await world.postgres.withProjectSnapshotFault(
        internalProjectId,
        "missing",
        async () => {
          for (let i = 0; i < trialCount; i++) {
            baseline.push(await sample("git_missing"));
          }
        },
      );
      for (const fault of [
        "incompatible",
        "invalid_handle",
        "not_found",
      ] as const) {
        await world.postgres.withProjectSnapshotFault(
          internalProjectId,
          fault,
          () => sample(`git_fallback_${fault}`),
        );
      }
      console.info(
        "CLOUD_COLD_START_SUMMARY",
        JSON.stringify({
          newProjectMs: first.elapsedMs,
          projectSnapshot: {
            count: optimized.length,
            p50Ms: percentile(optimized, 0.5),
            p95Ms: percentile(optimized, 0.95),
          },
          gitFallback: {
            count: baseline.length,
            p50Ms: percentile(baseline, 0.5),
            p95Ms: percentile(baseline, 0.95),
          },
        }),
      );
      // Keep the publication requirement explicit, but exercise Project
      // snapshot recovery first so an unprepared template environment still
      // produces useful provider evidence before failing this acceptance.
      await world.postgres.assertPublishedTemplateSnapshot(internalProjectId);
    });
  });
});

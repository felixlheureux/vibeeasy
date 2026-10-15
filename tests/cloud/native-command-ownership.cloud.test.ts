import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { escapedWriterProof } from "../../apps/platform/tests/support/command-ownership.js";
import { parseId } from "../../packages/contracts/src/index.js";
import { cloudTestConfig } from "./config.js";
import { CloudAcceptanceWorld } from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
import { CloudOAuthFlow } from "./oauth.js";
import { createDashboardProject } from "./project-creation.js";

it("observes the pinned hosted escaped-writer boundary and containment availability", async () => {
  const config = cloudTestConfig();
  await CloudAcceptanceWorld.run(config, async (world) => {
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
    world.client = await CloudMcpClient.authorize(config.platformUrl, oauth);
    const client = world.client;
    const project = await createDashboardProject(
      config.platformUrl,
      oauth.identity().sessionCookie,
      {
        name: `Native ownership ${world.runId}`,
        template: "basic",
      },
    );
    world.projectId = parseId("project", project.id);
    console.info(
      "NATIVE_OWNERSHIP_FIXTURE",
      JSON.stringify({ runId: world.runId, projectId: world.projectId }),
    );
    const result = await world.client.callTool("workspace.exec", {
      project_id: project.id,
      argv: ["node", "-e", escapedWriterProof],
    });
    expect(result, JSON.stringify(result)).toMatchObject({
      exit_code: 0,
      execution_outcome: "completed",
    });
    expect(JSON.parse(String(result.stdout))).toEqual({
      command: "completed",
      escapedWriterAfterExit: true,
      allWritersStopped: false,
    });
    const containment = await world.client.callTool("workspace.exec", {
      project_id: project.id,
      argv: [
        "unshare",
        "--pid",
        "--fork",
        "--mount-proc",
        "/bin/sh",
        "-c",
        "test $$ -eq 1",
      ],
    });
    process.stdout.write(
      `NATIVE_OWNERSHIP_OBSERVATION ${JSON.stringify({
        counterexample: true,
        namespaceExit: containment.exit_code,
        namespaceOutcome: containment.execution_outcome,
        namespaceStderr: containment.stderr,
        provider: await world.cloudflare.inspectDiagnostics(world.projectId),
      })}\n`,
    );
    // This investigation records support explicitly; absence is not acceptance
    // of a replacement containment mechanism or permission to relax admission.
    expect(containment, JSON.stringify(containment)).toMatchObject({
      exit_code: 0,
      execution_outcome: "completed",
    });
    const script = readFileSync(
      new URL(
        "../../apps/platform/tests/support/namespace-ownership.mjs",
        import.meta.url,
      ),
      "utf8",
    );
    const fixture = "/workspace/project/namespace-fixture.mjs";
    await world.client.callTool("workspace.write", {
      project_id: project.id,
      path: "namespace-fixture.mjs",
      content: script,
    });
    for (const mode of ["nonzero", "timeout", "cancel", "late_launch"]) {
      const selected = {
        execution: randomUUID(),
        generation: randomUUID(),
        mode: mode === "nonzero" ? "nonzero" : "live",
        timeoutMs: mode === "timeout" ? 1500 : 20000,
        deferLaunch: mode === "late_launch",
        fixture,
      };
      const invoke = async (action: string) => {
        process.stdout.write(
          `NATIVE_NAMESPACE_PHASE ${JSON.stringify({ mode, action })}\n`,
        );
        const reply = await client.callTool("workspace.exec", {
          project_id: project.id,
          argv: [
            "node",
            "--input-type=module",
            "-e",
            script,
            "--",
            `proof:${action}`,
            JSON.stringify(selected),
          ],
        });
        expect(reply, JSON.stringify(reply)).toMatchObject({
          exit_code: 0,
          execution_outcome: "completed",
        });
        return JSON.parse(String(reply.stdout));
      };
      let primary: unknown;
      try {
        expect(await invoke("start")).toMatchObject({ created: true });
        expect(await invoke("start")).toMatchObject({ created: false });
        if (mode === "cancel") {
          let ready = await invoke("inspect");
          const readyBy = Date.now() + 10000;
          while (!ready.escapedReady && Date.now() < readyBy)
            ready = await invoke("inspect");
          expect(ready.escapedReady).toBe(true);
        }
        if (mode === "cancel" || mode === "late_launch") await invoke("cancel");
        let state = await invoke("inspect");
        const deadline = Date.now() + 10000;
        while (state.activity !== "settled" && Date.now() < deadline)
          state = await invoke("inspect");
        expect(state).toMatchObject({ activity: "settled", empty: true });
        expect(state.terminal).toMatchObject({
          reason:
            mode === "nonzero"
              ? "exited"
              : mode === "timeout"
                ? "timed_out"
                : "cancelled",
        });
        if (mode === "late_launch") expect(state.starts).toBe("");
        else
          expect(state).toMatchObject({
            starts: "1",
            partial: "partial source survives",
            denied: true,
            escapedReady: true,
          });
        process.stdout.write(
          `NATIVE_NAMESPACE_PROOF ${JSON.stringify({ mode, state })}\n`,
        );
      } catch (error) {
        primary = error;
      }
      try {
        expect(await invoke("cleanup")).toEqual({ cleaned: true });
      } catch (cleanup) {
        throw new AggregateError(
          primary ? [primary, cleanup] : [cleanup],
          "Hosted namespace fixture cleanup failed",
        );
      }
      if (primary) throw primary;
    }
  });
});

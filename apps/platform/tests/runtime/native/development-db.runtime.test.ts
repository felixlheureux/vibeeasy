import { DEFAULT_QUOTA_POLICY } from "@vibeeasy/config";
import { newUuidV7 } from "@vibeeasy/contracts";
import { describe, expect, inject, it } from "vitest";
import { OperationDeadline } from "../../../src/sandbox/deadlines.js";
import { SandboxDevelopmentDbImporter } from "../../../src/sandbox/development-db-import.js";
import { SandboxDevelopmentDbSnapshotRuntime } from "../../../src/sandbox/development-db-snapshots.js";
import { applyLocalD1Migrations } from "../../../src/sandbox/local-d1.js";
import {
  LOCAL_D1_PERSIST_PATH,
  PROJECT_DIR,
  quiesceDevServer,
  runCommand,
  startDevServer,
} from "../../../src/sandbox/processes.js";
import { expectCompletedCommandResult } from "../native-command-result.js";
import { currentNativeSandbox, leasedNativeSandbox } from "./lease-fixture.js";

describe("native starter D1 snapshot integration", () => {
  it("shares Vite/migration state and restores streamed SQL before runtime readiness", async () => {
    const id = newUuidV7();
    const sandbox = await leasedNativeSandbox(id);
    const resolve = () => currentNativeSandbox(id);
    const deadline = new OperationDeadline(180000);
    let cleanupExport: (() => Promise<void>) | undefined;
    let cleanupStage: (() => Promise<void>) | undefined;
    const command = async (argv: [string, ...string[]]) => {
      const reply = await runCommand(resolve(), argv, {
        deadline,
        maxOutputBytes: 8192,
        timeoutMs: deadline.remainingMs(90000),
      });
      expectCompletedCommandResult(reply);
      return reply;
    };
    const sql = (query: string) =>
      command([
        "pnpm",
        "exec",
        "wrangler",
        "d1",
        "execute",
        "DB",
        "--local",
        `--persist-to=${LOCAL_D1_PERSIST_PATH}`,
        `--command=${query}`,
      ]);
    const count = async () => {
      const response = await resolve().fetch(
        new Request("http://localhost:5173/api/database"),
      );
      expect(response.status).toBe(200);
      return response.json();
    };
    try {
      await sandbox.mkdir(PROJECT_DIR);
      for (const [name, content] of Object.entries(
        inject("starterApplication") as Record<string, string>,
      )) {
        await sandbox.writeSource(
          `${PROJECT_DIR}/${name}`,
          new TextEncoder().encode(content),
          deadline.deadlineMs,
        );
      }
      await command([
        "pnpm",
        "install",
        "--offline",
        "--frozen-lockfile",
        "--store-dir",
        "/pnpm/store",
      ]);
      await applyLocalD1Migrations(resolve(), deadline);
      await sql("INSERT INTO notes (text) VALUES ('retained snapshot row')");
      await startDevServer(resolve(), {
        timeoutMs: deadline.remainingMs(60000),
      });
      expect(await count()).toMatchObject({ status: "ok", count: 1 });
      const beforeExit = await resolve().inspectRole(
        "dev",
        deadline.deadlineMs,
      );
      if (!beforeExit) throw Error("native_dev_role_missing");
      await sandbox.writeSource(
        `${PROJECT_DIR}/unsaved.txt`,
        new TextEncoder().encode("retained unsaved source"),
        deadline.deadlineMs,
      );
      // Exit the canonical application group without role-directory cleanup.
      await command(["kill", "--signal", "TERM", "--", `-${beforeExit.pid}`]);
      await expect
        .poll(
          async () =>
            (await resolve().inspectRole("dev", deadline.deadlineMs))?.state,
        )
        .toBe("exited");
      const replacement = await startDevServer(resolve(), {
        timeoutMs: deadline.remainingMs(60000),
      });
      expect(replacement.processId).not.toBe(beforeExit.id);
      expect(
        (await resolve().inspectRole("dev", deadline.deadlineMs))?.generation,
      ).toBe(beforeExit.generation);
      expect(await count()).toMatchObject({ status: "ok", count: 1 });
      expect(
        (await command(["cat", `${PROJECT_DIR}/unsaved.txt`])).stdout,
      ).toBe("retained unsaved source");

      expect(
        await quiesceDevServer(resolve(), deadline.remainingMs(10000)),
      ).toBe(true);
      const snapshots = new SandboxDevelopmentDbSnapshotRuntime(resolve);
      const artifact = await snapshots.exportSql(
        id,
        DEFAULT_QUOTA_POLICY.snapshots.maxSnapshotBytes,
        deadline,
      );
      cleanupExport = artifact.cleanup;
      await sql("INSERT INTO notes (text) VALUES ('discard after restore')");
      const staged = await snapshots.stageVerifiedSql(
        id,
        artifact.stream,
        artifact.sizeBytes,
        artifact.sha256,
        DEFAULT_QUOTA_POLICY.snapshots.maxSnapshotBytes,
        deadline,
      );
      cleanupStage = staged.cleanup;
      await new SandboxDevelopmentDbImporter(resolve).importVerifiedSql(
        id,
        staged.path,
        deadline,
      );
      await applyLocalD1Migrations(resolve(), deadline);
      await startDevServer(resolve(), {
        timeoutMs: deadline.remainingMs(60000),
      });
      expect(await count()).toMatchObject({ status: "ok", count: 1 });
    } finally {
      await cleanupStage?.();
      await cleanupExport?.();
      await resolve().destroyCompute({
        purpose: "owned_test_reset",
        correlationId: crypto.randomUUID(),
      });
    }
  }, 180000);
});

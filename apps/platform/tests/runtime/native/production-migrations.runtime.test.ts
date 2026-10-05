import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { DirectoryBackup } from "@cloudflare/sandbox";
import { PROJECT_SANDBOX_POLICY } from "@vibeeasy/config";
import { expect, it } from "vitest";
import type { SourceBackupRecord } from "../../../src/development-source-backups/record.js";
import { SOURCE_BACKUP_STORAGE } from "../../../src/sandbox/source-backups.js";

it("reads exact migration bytes from a real DirectoryBackup despite later mutable changes and rejects corrupt integrity", async () => {
  const runner = env.PRODUCTION_MIGRATION_RUNNER.getByName(crypto.randomUUID());
  let record: SourceBackupRecord | undefined;
  try {
    const capture = await runInDurableObject(
      runner,
      async (_instance, state) => {
        const container = state.container;
        if (!container) throw new Error("Missing fixture compute");
        container.start({
          image: container.images.migration,
          instance: "standard-1",
          enableInternet: false,
          env: { ...PROJECT_SANDBOX_POLICY.startupEnv },
        });
        const signal = AbortSignal.timeout(20_000);
        const process = await container.exec(
          [
            "sh",
            "-c",
            "mkdir -p /workspace/project/migrations; printf 'CREATE TABLE notes(id integer primary key, text text);' > /workspace/project/migrations/0001_notes.sql; git -C /workspace/project init -b vibeeasy/dev >/dev/null; git -C /workspace/project add .; git -C /workspace/project -c user.name=Fixture -c user.email=fixture@example.invalid commit -m initial >/dev/null; git -C /workspace/project rev-parse HEAD",
          ],
          { signal },
        );
        const output = await process.output();
        if ((await process.exitCode) !== 0)
          throw new Error("Fixture setup failed");
        const sha = new TextDecoder().decode(output.stdout).trim();
        const backups = new DirectoryBackup(
          container,
          state.exports.DirectoryBackupGateway,
          SOURCE_BACKUP_STORAGE,
        );
        const backup = await backups.backup({
          dir: "/workspace/project",
          signal,
        });
        const edit = await container.exec(
          [
            "sh",
            "-c",
            "printf 'uncheckpointed' > /workspace/project/migrations/0001_notes.sql",
          ],
          { signal, stdout: "ignore", stderr: "ignore" },
        );
        if ((await edit.exitCode) !== 0) throw new Error("Fixture edit failed");
        return { sha, backup };
      },
    );
    record = capture.backup;
    expect(await runner.read(record, capture.sha, Date.now() + 20_000)).toEqual(
      [
        {
          name: "0001_notes.sql",
          sql: "CREATE TABLE notes(id integer primary key, text text);",
        },
      ],
    );
    await runInDurableObject(runner, async (instance) => {
      await expect(
        instance.read(
          { ...capture.backup, sha256: "0".repeat(64) },
          capture.sha,
          Date.now() + 10_000,
        ),
      ).rejects.toMatchObject({ code: "deployment.failed" });
    });
  } finally {
    if (record) {
      const key = `${SOURCE_BACKUP_STORAGE.prefix}${record.id}.tar.zst`;
      await env.DEVELOPMENT_SOURCE_BACKUPS.delete(key);
      expect(await env.DEVELOPMENT_SOURCE_BACKUPS.head(key)).toBeNull();
    }
    await runInDurableObject(runner, async (_instance, state) => {
      await state.container?.destroy();
    });
  }
});

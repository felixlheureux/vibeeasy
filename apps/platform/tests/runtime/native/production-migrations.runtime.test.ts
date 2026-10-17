import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { DirectoryBackup } from "@cloudflare/sandbox";
import { PROJECT_SANDBOX_POLICY } from "@vibeeasy/config";
import { newUuidV7 } from "@vibeeasy/contracts";
import { expect, it, vi } from "vitest";
import { migrationBundle } from "../../../src/deployments/migration-bundle.js";
import {
  type SourceBackupRecord,
  SourceBackupRecordSchema,
} from "../../../src/development-source-backups/record.js";
import {
  getDiagnosticContext,
  projectPrivateError,
} from "../../../src/errors.js";
import { receiveNativeFailure } from "../../../src/sandbox/native-error.js";
import { SOURCE_BACKUP_STORAGE } from "../../../src/sandbox/source-backups.js";

const files = [
  { name: "0001_notes.sql", sql: "CREATE TABLE notes(id integer);" },
];

it("carries real compatibility process evidence across RPC and keeps admitted SQL fenced", async () => {
  const name = newUuidV7();
  const runner = env.PRODUCTION_MIGRATION_RUNNER.getByName(name);
  const providerId = crypto.randomUUID();
  const invalid = [{ name: "0001_bad.sql", sql: "SELECT 'SQL_CANARY';" }];
  const error = await runner
    .apply(providerId, invalid, Date.now() + 20000)
    .catch((error) => {
      try {
        receiveNativeFailure(error);
      } catch (restored) {
        return restored;
      }
    });
  const evidence = projectPrivateError(error).evidence;
  expect(getDiagnosticContext(error)?.origin_error_id).toMatch(
    /^[0-9a-f-]{36}$/,
  );
  expect(evidence.nodes).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        message: "SQLite rejected production migration compatibility",
        fields: expect.objectContaining({
          phase: "migration.compatibility",
          code: "ERR_SQLITE_ERROR",
        }),
      }),
      expect.objectContaining({
        fields: expect.objectContaining({ exit_code: 1 }),
      }),
    ]),
  );
  expect(JSON.stringify(evidence)).not.toMatch(
    /SQL_CANARY|owned-offline-migration-canary/,
  );
  expect(
    await runner.admission(
      providerId,
      migrationBundle(invalid).sha256,
      Date.now() + 10000,
    ),
  ).toBe("admitted");
  await expect(
    runInDurableObject(runner, async (_instance, state) => {
      expect(state.container?.running).toBe(false);
      state.abort("owned migration receipt restart");
    }),
  ).rejects.toThrow("owned migration receipt restart");
  const restarted = env.PRODUCTION_MIGRATION_RUNNER.getByName(name);
  expect(await restarted.apply(providerId, invalid, Date.now() + 10000)).toBe(
    "already_admitted",
  );
});

it("carries the selected CLI provider failure across actual native process and RPC without raw stderr", async () => {
  const runner = env.PRODUCTION_MIGRATION_RUNNER.getByName(newUuidV7());
  try {
    await runInDurableObject(runner, async (instance, state) => {
      await (instance as unknown as ComputeSeams).start(Date.now() + 20000);
      if (!state.container) throw new Error("Missing fixture container");
      // Substitute only upstream CLI/provider output; framing, pipes and RPC are real.
      const script = `process.stderr.write('Status code: 403\\nBody: '+JSON.stringify({ errors: [{ code: 7500, message: process.env.CLOUDFLARE_API_TOKEN+' CREATE TABLE SQL_CANARY(id); RESULT_CANARY' }] })); process.exitCode=7;`;
      const write = await state.container.exec([
        "node",
        "-e",
        "require('node:fs').writeFileSync('/opt/vibeeasy-migrations/node_modules/cf/bin/cf', process.argv[1])",
        script,
      ]);
      expect(await write.exitCode).toBe(0);
    });
    const error = await runner
      .inspect(crypto.randomUUID(), Date.now() + 20000)
      .catch((error) => error);
    const evidence = projectPrivateError(error).evidence;
    expect(evidence.nodes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          message: "Official migration CLI exited unsuccessfully",
          fields: expect.objectContaining({
            phase: "migration.cli",
            code: 7500,
            status: 403,
            exit_code: 7,
          }),
        }),
      ]),
    );
    expect(JSON.stringify(evidence)).not.toMatch(
      /SQL_CANARY|RESULT_CANARY|owned-offline-migration-canary|CREATE TABLE/,
    );
  } finally {
    await runInDurableObject(runner, async (_instance, state) => {
      await state.container?.destroy();
    });
  }
});

it("preserves primary process and native cleanup failures separately and leaves compute uncertain", async () => {
  const runner = env.PRODUCTION_MIGRATION_RUNNER.getByName(newUuidV7());
  try {
    const evidence = await runInDurableObject(
      runner,
      async (instance, state) => {
        if (!state.container) throw new Error("Missing fixture container");
        const destroy = vi
          .spyOn(state.container, "destroy")
          .mockRejectedValueOnce(new Error("owned native destroy rejection"));
        try {
          const error = await instance
            .apply(
              crypto.randomUUID(),
              [{ name: "0001_bad.sql", sql: "SELECT 1;" }],
              Date.now() + 20000,
            )
            .catch((error) => error);
          expect(Reflect.get(instance, "uncertain")).toBe(true);
          await expect(
            instance.inspect(crypto.randomUUID(), Date.now() + 10000),
          ).rejects.toMatchObject({ code: "deployment.failed" });
          return projectPrivateError(error).evidence;
        } finally {
          destroy.mockRestore();
        }
      },
    );
    expect(evidence.nodes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          message: "SQLite rejected production migration compatibility",
        }),
        expect.objectContaining({
          message: "owned native destroy rejection",
          fields: expect.objectContaining({ phase: "migration.cleanup" }),
        }),
      ]),
    );
  } finally {
    await runInDurableObject(runner, async (_instance, state) => {
      await state.container?.destroy();
    });
  }
});

it.each(["malformed", "oversized", "result"])(
  "preserves explicit partial evidence for actual %s process output",
  async (kind) => {
    const runner = env.PRODUCTION_MIGRATION_RUNNER.getByName(newUuidV7());
    try {
      await runInDurableObject(runner, async (instance, state) => {
        await (instance as unknown as ComputeSeams).start(Date.now() + 20000);
        if (!state.container) throw new Error("Missing fixture container");
        const script =
          kind === "result"
            ? "process.stdout.write('SQL_CANARY malformed');"
            : `process.stderr.write(${JSON.stringify(kind === "oversized" ? "x".repeat(5000) : "SQL_CANARY malformed")}); process.exitCode=3;`;
        const write = await state.container.exec([
          "node",
          "-e",
          "require('node:fs').writeFileSync('/opt/vibeeasy-migrations/runner.mts', process.argv[1])",
          script,
        ]);
        expect(await write.exitCode).toBe(0);
      });
      const error = await runner
        .inspect(crypto.randomUUID(), Date.now() + 20000)
        .catch((error) => error);
      const evidence = projectPrivateError(error).evidence;
      expect(JSON.stringify(evidence)).not.toContain("SQL_CANARY");
      expect(evidence.nodes).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            message:
              kind === "result"
                ? "Migration result JSON is malformed"
                : kind === "oversized"
                  ? "Native byte limit exceeded"
                  : "Migration diagnostic frame is malformed or missing",
          }),
        ]),
      );
      if (kind !== "result")
        expect(evidence.nodes).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              fields: expect.objectContaining({ exit_code: 3 }),
            }),
          ]),
        );
    } finally {
      await runInDurableObject(runner, async (_instance, state) => {
        await state.container?.destroy();
      });
    }
  },
);

it("observes admission absence and exact receipt without starting compute or changing storage", async () => {
  const runner = env.PRODUCTION_MIGRATION_RUNNER.getByName(crypto.randomUUID());
  const providerId = crypto.randomUUID();
  const manifestSha256 = migrationBundle(files).sha256;
  expect(
    await runner.admission(providerId, manifestSha256, Date.now() + 10_000),
  ).toBe("not_admitted");
  await runInDurableObject(runner, async (_instance, state) => {
    expect(await state.storage.get("apply-started")).toBeUndefined();
    expect(state.container?.running).toBe(false);
    for (const field of ["busy", "uncertain"]) {
      Reflect.set(_instance, field, true);
      try {
        await expect(
          _instance.admission(providerId, manifestSha256, Date.now() + 10_000),
        ).rejects.toMatchObject({ code: "deployment.failed" });
      } finally {
        Reflect.set(_instance, field, false);
      }
    }
    await state.storage.put("apply-started", { providerId, manifestSha256 });
    await state.storage.sync();
  });
  await evictDurableObject(runner);
  expect(
    await runner.admission(providerId, manifestSha256, Date.now() + 10_000),
  ).toBe("admitted");
  await runInDurableObject(runner, async (instance, state) => {
    for (const [id, digest] of [
      [crypto.randomUUID(), manifestSha256],
      [providerId, "0".repeat(64)],
    ] as const) {
      await expect(
        instance.admission(id, digest, Date.now() + 10_000),
      ).rejects.toMatchObject({ code: "deployment.failed" });
    }
    expect(await state.storage.get("apply-started")).toEqual({
      providerId,
      manifestSha256,
    });
    expect(state.container?.running).toBe(false);
  });
});

// Substitute only compute/provider execution; admission uses the production
// method and actual workerd SQLite storage, including explicit DO eviction.
type ComputeSeams = {
  start(deadlineMs: number): Promise<void>;
  command(
    input: object,
    deadlineMs: number,
    credentials?: boolean,
  ): Promise<unknown>;
};

it("admits apply once under concurrency and retains its exact receipt after response loss and eviction", async () => {
  const runner = env.PRODUCTION_MIGRATION_RUNNER.getByName(crypto.randomUUID());
  const providerId = crypto.randomUUID();
  const digest = migrationBundle(files).sha256;
  try {
    await runInDurableObject(runner, async (instance, state) => {
      const seams = instance as unknown as ComputeSeams;
      const start = vi.spyOn(seams, "start").mockResolvedValue();
      let entered!: () => void, release!: () => void;
      const started = new Promise<void>((resolve) => {
        entered = resolve;
      });
      const barrier = new Promise<void>((resolve) => {
        release = resolve;
      });
      const command = vi
        .spyOn(seams, "command")
        .mockImplementation(async () => {
          expect(await state.storage.get("apply-started")).toEqual({
            providerId,
            manifestSha256: digest,
          });
          await state.storage.put("fixture-provider-calls", 1);
          entered();
          await barrier;
          throw new Error("owned lost provider response");
        });
      const first = instance
        .apply(providerId, files, Date.now() + 10_000)
        .catch((error) => error);
      await started;
      try {
        await expect(
          instance.apply(providerId, files, Date.now() + 10_000),
        ).rejects.toMatchObject({ code: "deployment.failed" });
      } finally {
        release();
      }
      try {
        expect(await first).toMatchObject({ code: "deployment.failed" });
        expect(command).toHaveBeenCalledTimes(1);
      } finally {
        command.mockRestore();
        start.mockRestore();
      }
    });
    await evictDurableObject(runner);
    expect(
      await runner.admission(providerId, digest, Date.now() + 10_000),
    ).toBe("admitted");
    expect(await runner.apply(providerId, files, Date.now() + 10_000)).toBe(
      "already_admitted",
    );
    await runInDurableObject(runner, async (_instance, state) => {
      expect(await state.storage.get("fixture-provider-calls")).toBe(1);
      expect(await state.storage.get("apply-started")).toEqual({
        providerId,
        manifestSha256: digest,
      });
      expect(state.container?.running).toBe(false);
    });
  } finally {
    await runInDurableObject(runner, async (_instance, state) => {
      await state.container?.destroy();
    });
  }
});

it.each(["provider", "manifest"])(
  "fails closed on conflicting %s admission after eviction",
  async (kind) => {
    const runner = env.PRODUCTION_MIGRATION_RUNNER.getByName(
      crypto.randomUUID(),
    );
    const providerId = crypto.randomUUID();
    const receipt = {
      providerId,
      manifestSha256: migrationBundle(files).sha256,
    };
    try {
      await runInDurableObject(runner, async (instance, state) => {
        const seams = instance as unknown as ComputeSeams;
        const start = vi.spyOn(seams, "start").mockResolvedValue();
        const command = vi.spyOn(seams, "command").mockResolvedValue(null);
        try {
          expect(
            await instance.apply(providerId, files, Date.now() + 10_000),
          ).toBe("applied");
          expect(command).toHaveBeenCalledTimes(1);
        } finally {
          command.mockRestore();
          start.mockRestore();
        }
        expect(await state.storage.get("apply-started")).toEqual(receipt);
      });
      await evictDurableObject(runner);
      await runInDurableObject(runner, async (instance, state) => {
        await expect(
          instance.apply(
            kind === "provider" ? crypto.randomUUID() : providerId,
            kind === "manifest"
              ? [{ ...files[0], sql: "CREATE TABLE other(id integer);" }]
              : files,
            Date.now() + 10_000,
          ),
        ).rejects.toMatchObject({ code: "deployment.failed" });
        expect(await state.storage.get("apply-started")).toEqual(receipt);
        expect(state.container?.running).toBe(false);
      });
    } finally {
      await runInDurableObject(runner, async (_instance, state) => {
        await state.container?.destroy();
      });
    }
  },
);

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
    record = SourceBackupRecordSchema.parse(capture.backup);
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
          SourceBackupRecordSchema.parse({
            ...capture.backup,
            sha256: "0".repeat(64),
          }),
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

import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { describe, expect, it, vi } from "vitest";
import { SandboxDevelopmentDbSnapshotRuntime } from "./development-db-snapshots.js";
import { applyLocalD1Migrations, localD1Fingerprint } from "./local-d1.js";
import { LOCAL_D1_PERSIST_PATH } from "./processes.js";

const fingerprint = "a".repeat(64);
const execFileAsync = promisify(execFile);

function sandbox(exitCode = 0, stdout = fingerprint, timedOut = false) {
  return {
    mkdir: vi.fn(async () => {}),
    readFile: vi.fn(async () => ({ content: "{}" })),
    exec: vi.fn(async () => ({
      output: async () => ({
        exitCode,
        stdout,
        stderr: "sensitive SQL must not enter errors",
        timedOut,
      }),
    })),
  };
}

describe("Project local D1 preparation", () => {
  it("uses the locked Project checkout to inspect the local binding", async () => {
    const runtime = sandbox();
    await expect(localD1Fingerprint(runtime as never)).resolves.toBe(
      fingerprint,
    );
    expect(runtime.exec).toHaveBeenCalledWith(
      expect.arrayContaining(["node", "-e"]),
      expect.objectContaining({ cwd: "/workspace/project" }),
    );
    const calls = runtime.exec.mock.calls as unknown as [string[]][];
    const script = calls.find(([argv]) => argv[0] === "node")?.[0]?.[2] ?? "";
    expect(script).toContain("entry.binding === 'DB'");
    expect(script).toContain("entry.remote === true");
    expect(script).toContain("hash.update(name).update(fs.readFileSync(file))");
  });

  it("rejects a second local D1 binding before checkpoint export starts", async () => {
    const checkout = await mkdtemp(join(tmpdir(), "vibeeasy-single-d1-"));
    const configPath = join(checkout, "wrangler.jsonc");
    const binding = {
      binding: "DB",
      remote: false,
      migrations_dir: "migrations",
    };
    const runtime = {
      mkdir: vi.fn(async () => {}),
      exec: vi.fn(async (argv: string[]) => ({
        output: async () => {
          if (argv[0] === "test") {
            return { exitCode: 0, stdout: "", stderr: "" };
          }
          try {
            const result = await execFileAsync(argv[0] ?? "", argv.slice(1), {
              cwd: checkout,
            });
            return { exitCode: 0, ...result };
          } catch (error) {
            const failure = error as {
              code?: number;
              stdout?: string;
              stderr?: string;
            };
            return {
              exitCode: failure.code ?? 1,
              stdout: failure.stdout ?? "",
              stderr: failure.stderr ?? "",
            };
          }
        },
      })),
    };
    try {
      await mkdir(join(checkout, "migrations"));
      await writeFile(
        join(checkout, "migrations/0000_initial.sql"),
        "CREATE TABLE notes (id INTEGER PRIMARY KEY);\n",
      );
      await writeFile(join(checkout, "vite.config.ts"), "export default {};\n");
      await symlink(
        resolve(
          import.meta.dirname,
          "../../../../templates/starter/node_modules",
        ),
        join(checkout, "node_modules"),
        "dir",
      );
      await writeFile(configPath, JSON.stringify({ d1_databases: [binding] }));
      await expect(localD1Fingerprint(runtime as never)).resolves.toMatch(
        /^[a-f0-9]{64}$/,
      );

      await writeFile(
        configPath,
        JSON.stringify({
          d1_databases: [binding, { ...binding, binding: "OTHER" }],
        }),
      );
      const snapshots = new SandboxDevelopmentDbSnapshotRuntime(
        () => runtime as never,
      );
      await expect(snapshots.exportSql("project", 1024)).rejects.toMatchObject({
        code: "workspace.unavailable",
        cause: expect.objectContaining({
          message: "local_d1_config_invalid",
        }),
      });
      expect(runtime.mkdir).not.toHaveBeenCalled();
    } finally {
      await rm(checkout, { recursive: true, force: true });
    }
  });

  it("applies only local migrations against the same explicit persistence root", async () => {
    const runtime = sandbox(0, "");
    await applyLocalD1Migrations(runtime as never);
    expect(runtime.mkdir).toHaveBeenCalledWith(LOCAL_D1_PERSIST_PATH, {
      recursive: true,
    });
    expect(runtime.exec).toHaveBeenCalledWith(
      [
        "pnpm",
        "exec",
        "wrangler",
        "d1",
        "migrations",
        "apply",
        "DB",
        "--local",
        `--persist-to=${LOCAL_D1_PERSIST_PATH}`,
      ],
      expect.objectContaining({
        cwd: "/workspace/project",
        env: expect.objectContaining({ CI: "true" }),
      }),
    );
  });

  it("blocks readiness on migration failure without exposing command output", async () => {
    const runtime = sandbox(1, "0001_add_notes.sql SELECT secret FROM users");
    const error = await applyLocalD1Migrations(runtime as never).catch(
      (failure: unknown) => failure,
    );
    expect(error).toMatchObject({ code: "workspace.unavailable" });
    expect((error as { cause: Error }).cause.message).toContain(
      "0001_add_notes.sql",
    );
    expect((error as { cause: Error }).cause.message).not.toContain("SELECT");
  });

  it("treats migration timeout as an unknown outcome", async () => {
    const runtime = sandbox(-1, "", true);
    await expect(
      applyLocalD1Migrations(runtime as never),
    ).rejects.toMatchObject({
      code: "workspace.outcome_unknown",
    });
  });
});

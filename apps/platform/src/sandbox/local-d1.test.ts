import { describe, expect, it, vi } from "vitest";
import { applyLocalD1Migrations, localD1Fingerprint } from "./local-d1.js";
import { LOCAL_D1_PERSIST_PATH } from "./processes.js";

const fingerprint = "a".repeat(64);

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

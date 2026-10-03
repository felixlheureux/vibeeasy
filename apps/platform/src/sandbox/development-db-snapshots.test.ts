import { describe, expect, it, vi } from "vitest";
import { SandboxDevelopmentDbSnapshotRuntime } from "./development-db-snapshots.js";
import { LOCAL_D1_PERSIST_PATH } from "./processes.js";

const sha256 = "a".repeat(64);

function sandbox(inspectExitCode = 0, virtualTable = false) {
  const calls: string[][] = [];
  const runtime = {
    mkdir: vi.fn(async () => {}),
    readArtifact: vi.fn(
      async () =>
        new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(new TextEncoder().encode("SELECT 1;\n  "));
            controller.close();
          },
        }),
    ),
    runCommand: vi.fn(async ({ argv }: { argv: string[] }) => {
      calls.push(argv);
      const script = argv[2] ?? "";
      let stdout = "";
      let exitCode = 0;
      if (script.includes("hash.update(name)")) stdout = sha256;
      if (argv.includes("execute") && argv.includes("--json")) {
        stdout = JSON.stringify([
          { results: virtualTable ? [{ unsupported: 1 }] : [] },
        ]);
      }
      if (script.includes("snapshot_size_invalid")) {
        stdout = JSON.stringify({ sizeBytes: 12, sha256 });
        exitCode = inspectExitCode;
      }
      return {
        kind: "result",
        execution_outcome: "completed",
        truncated: false,
        ...{
          exit_code: exitCode,
          stdout,
          stderr: "secret SQL",
          timed_out: false,
        },
      };
    }),
  };
  return { runtime, calls };
}

describe("Sandbox development D1 snapshot export", () => {
  it("uses the canonical local D1 root through a runtime-only config and streams SQL", async () => {
    const { runtime, calls } = sandbox();
    const provider = new SandboxDevelopmentDbSnapshotRuntime(
      () => runtime as never,
    );
    const artifact = await provider.exportSql("project-internal-id", 100);
    expect(artifact).toMatchObject({ sizeBytes: 12, sha256 });
    expect(artifact.stream).toBeInstanceOf(ReadableStream);
    expect(
      calls.some(
        (argv) =>
          argv[0] === "node" &&
          argv[2]?.includes("fs.symlinkSync(root") &&
          argv.at(-1) === LOCAL_D1_PERSIST_PATH,
      ),
    ).toBe(true);
    expect(
      calls.some(
        (argv) =>
          argv[0] === "pnpm" &&
          argv.includes("export") &&
          argv.includes("--local") &&
          argv.some((arg) =>
            arg.startsWith("--config=/workspace/.vibeeasy/snapshot-transfer/"),
          ),
      ),
    ).toBe(true);
    await artifact.cleanup();
    expect(calls.some((argv) => argv[2]?.includes("fs.rmSync(dir"))).toBe(true);
  });

  it("cleans the temporary artifact and omits SQL from a failed inspection", async () => {
    const { runtime, calls } = sandbox(1);
    const provider = new SandboxDevelopmentDbSnapshotRuntime(
      () => runtime as never,
    );
    const error = await provider
      .exportSql("project-internal-id", 100)
      .catch((value: unknown) => value);
    expect(error).toMatchObject({ code: "workspace.unavailable" });
    expect(JSON.stringify(error)).not.toContain("secret SQL");
    expect(runtime.readArtifact).not.toHaveBeenCalled();
    expect(calls.some((argv) => argv[2]?.includes("fs.rmSync(dir"))).toBe(true);
  });

  it("rejects virtual tables before export without exposing schema SQL", async () => {
    const { runtime, calls } = sandbox(0, true);
    const provider = new SandboxDevelopmentDbSnapshotRuntime(
      () => runtime as never,
    );
    const error = await provider
      .exportSql("project-internal-id", 100)
      .catch((value: unknown) => value);
    expect(error).toMatchObject({ code: "workspace.snapshot_unsupported" });
    expect((error as Error).cause).toMatchObject({
      message: "snapshot_virtual_tables_unsupported",
    });
    expect(calls.some((argv) => argv.includes("export"))).toBe(false);
    expect(runtime.readArtifact).not.toHaveBeenCalled();
    expect(JSON.stringify(error)).not.toContain("secret SQL");
  });
});

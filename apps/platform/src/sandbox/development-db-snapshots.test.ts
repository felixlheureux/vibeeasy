import { describe, expect, it, vi } from "vitest";
import { SandboxDevelopmentDbSnapshotRuntime } from "./development-db-snapshots.js";
import { LOCAL_D1_PERSIST_PATH } from "./processes.js";

const sha256 = "a".repeat(64);

function sandbox(inspectExitCode = 0, virtualTable = false) {
  const calls: string[][] = [];
  const runtime = {
    mkdir: vi.fn(async () => {}),
    writeArtifact: vi.fn(async () => {}),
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

  it.each([
    "context",
    "portability",
    "export",
    "data_export",
    "combine",
    "inspection",
  ])(
    "retains evidence and cannot verify an exit-zero unknown %s",
    async (phase) => {
      const { runtime, calls } = sandbox();
      const run = runtime.runCommand.getMockImplementation();
      if (!run) throw new Error("missing command fixture");
      runtime.runCommand.mockImplementation(async (input) => {
        const result = await run(input);
        const target =
          phase === "context"
            ? input.argv[2]?.includes("fs.symlinkSync(root")
            : phase === "portability"
              ? input.argv.includes("--json")
              : phase === "export"
                ? input.argv.includes("--no-data")
                : phase === "data_export"
                  ? input.argv.includes("--no-schema")
                  : phase === "combine"
                    ? input.argv[2]?.includes("snapshot_export_file_invalid")
                    : input.argv[2]?.includes("snapshot_size_invalid");
        return {
          ...result,
          execution_outcome: target ? "unknown" : "completed",
        };
      });
      await expect(
        new SandboxDevelopmentDbSnapshotRuntime(
          () => runtime as never,
        ).exportSql("project", 100),
      ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
      expect(runtime.readArtifact).not.toHaveBeenCalled();
      expect(calls.some((argv) => argv[2]?.includes("fs.rmSync(dir"))).toBe(
        false,
      );
      if (["context", "portability"].includes(phase))
        expect(calls.some((argv) => argv.includes("export"))).toBe(false);
    },
  );

  it("cannot certify staged SQL after unknown integrity inspection", async () => {
    const { runtime, calls } = sandbox();
    const run = runtime.runCommand.getMockImplementation();
    if (!run) throw new Error("missing command fixture");
    runtime.runCommand.mockImplementation(async (input) => ({
      ...(await run(input)),
      execution_outcome: input.argv[2]?.includes("snapshot_size_invalid")
        ? "unknown"
        : "completed",
    }));
    await expect(
      new SandboxDevelopmentDbSnapshotRuntime(
        () => runtime as never,
      ).stageVerifiedSql(
        "project",
        new ReadableStream({
          start(c) {
            c.close();
          },
        }),
        12,
        sha256,
        100,
      ),
    ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
    expect(runtime.writeArtifact).toHaveBeenCalledOnce();
    expect(calls.some((argv) => argv[2]?.includes("fs.rmSync(dir"))).toBe(
      false,
    );
  });

  it("cleanup failure cannot replace a known inspection failure", async () => {
    const { runtime } = sandbox(1);
    const run = runtime.runCommand.getMockImplementation();
    if (!run) throw new Error("missing command fixture");
    runtime.runCommand.mockImplementation(async (input) => {
      if (input.argv[2]?.includes("fs.rmSync(dir"))
        throw Error("cleanup disconnected");
      return run(input);
    });
    await expect(
      new SandboxDevelopmentDbSnapshotRuntime(() => runtime as never).exportSql(
        "project",
        100,
      ),
    ).rejects.toMatchObject({
      code: "workspace.outcome_unknown",
      cause: {
        errors: [
          expect.objectContaining({
            cause: expect.objectContaining({
              message: "snapshot_inspection_failed",
            }),
          }),
          expect.objectContaining({ code: "execution.outcome_unknown" }),
        ],
      },
    });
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

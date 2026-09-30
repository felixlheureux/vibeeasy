import { describe, expect, it, vi } from "vitest";
import { SandboxDevelopmentDbImporter } from "./development-db-import.js";
import { LOCAL_D1_PERSIST_PATH } from "./processes.js";

const sqlPath =
  "/workspace/.vibeeasy/snapshot-transfer/018f0000-0000-7000-8000-000000000000/restore.sql";

function sandbox(importExitCode = 0) {
  const calls: string[][] = [];
  const runtime = {
    listProcesses: vi.fn(async () => []),
    mkdir: vi.fn(async () => {}),
    exec: vi.fn(async (argv: string[]) => {
      calls.push(argv);
      return {
        output: async () => ({
          exitCode: argv.includes("execute") ? importExitCode : 0,
          stdout: "",
          stderr: "customer SQL secret",
          timedOut: false,
        }),
      };
    }),
  };
  return { runtime, calls };
}

describe("development DB clean import", () => {
  it("resets the owned local root before each local SQL import attempt", async () => {
    const { runtime, calls } = sandbox();
    const importer = new SandboxDevelopmentDbImporter(() => runtime as never);
    await importer.importVerifiedSql("project", sqlPath);
    await importer.importVerifiedSql("project", sqlPath);
    expect(
      calls.filter(
        (argv) => argv[0] === "node" && argv[2]?.includes("fs.rmSync(target"),
      ),
    ).toHaveLength(2);
    expect(calls.filter((argv) => argv.includes("execute"))).toEqual([
      [
        "pnpm",
        "exec",
        "wrangler",
        "d1",
        "execute",
        "DB",
        "--local",
        "--yes",
        `--persist-to=${LOCAL_D1_PERSIST_PATH}`,
        `--file=${sqlPath}`,
      ],
      [
        "pnpm",
        "exec",
        "wrangler",
        "d1",
        "execute",
        "DB",
        "--local",
        "--yes",
        `--persist-to=${LOCAL_D1_PERSIST_PATH}`,
        `--file=${sqlPath}`,
      ],
    ]);
  });

  it("keeps import output private and fails without marking recovery complete", async () => {
    const { runtime } = sandbox(1);
    const importer = new SandboxDevelopmentDbImporter(() => runtime as never);
    const error = await importer
      .importVerifiedSql("project", sqlPath)
      .catch((value: unknown) => value);
    expect(error).toMatchObject({ code: "workspace.unavailable" });
    expect(JSON.stringify(error)).not.toContain("customer SQL secret");
  });
});

import {
  NATIVE_VERIFICATION_EXAMPLE,
  ProjectCreationCatalogSchema,
  ProjectCreationTemplateKeySchema,
} from "@vibeeasy/contracts";
import { PROJECT_CREATION_PRESENTATION } from "../../apps/platform/src/projects/creation-catalog.js";

// Synthetic catalog for protocol/AX proof; PostgreSQL tests own publication/rights.
export const FIXTURE_CREATION_CATALOG = ProjectCreationCatalogSchema.parse({
  templates: ProjectCreationTemplateKeySchema.options.map((key) => ({
    key,
    ...PROJECT_CREATION_PRESENTATION[key],
    inclusion: "included",
    availability: { available: true, reason: null },
    database: {
      supported: true,
      inclusion: "included",
      available: true,
      required: key === "app",
      default_enabled: key === "app",
    },
    accounts: {
      supported: key === "app",
      inclusion: "included",
      available: key === "app",
      required: key === "app",
      default_enabled: key === "app",
      public_signup_default: key === "app" ? "open" : null,
    },
  })),
});

import type {
  SourceBackupReceipt,
  SourceBackupRecord,
} from "../../apps/platform/src/development-source-backups/record.js";
import { VibeEasyError } from "../../apps/platform/src/errors.js";
import type {
  WorkspaceRuntime,
  WorkspaceSource,
  WorkspaceSourceRuntime,
  WorkspaceState,
} from "../../apps/platform/src/ide/runtime.js";

export const DEFAULT_FIXTURE_FILES: Record<string, string> = {
  "package.json": JSON.stringify(
    {
      name: "fixture-app",
      version: "1.0.0",
      type: "module",
      scripts: {
        test: "vitest run",
        build: "tsc",
      },
      dependencies: {},
    },
    null,
    2,
  ),
  "src/index.ts": `import { add, multiply } from "./math.js";

export function greet(name: string): string {
  return \`Hello, \${name}!\`;
}

export function calculateTotal(a: number, b: number): number {
  const sum = add(a, b);
  return multiply(sum, 2);
}
`,
  "src/math.ts": `export function add(a: number, b: number): number {
  return a + b;
}

export function subtract(a: number, b: number): number {
  return a - b;
}

export function multiply(a: number, b: number): number {
  return a * b;
}
`,
  "src/config.ts": `export const config = {
  env: "development",
  port: 3000,
  debug: true,
};
`,
  "src/service.ts": `export function validateUser(user: { id: string; active: boolean }): boolean {
  if (!user.id) {
    return false;
  }
  if (!user.active) {
    return false;
  }
  return true;
}
`,
  "README.md": `# Fixture Application

Deterministic test workspace for Agent Experience (AX) evaluation.
`,
};

function normalizePath(p: string): string {
  return p.replace(/^\.?\/?/, "").replace(/\/+/g, "/");
}

export class FixtureWorkspaceRuntime
  implements WorkspaceRuntime, WorkspaceSourceRuntime
{
  async startExec(
    projectId: string,
    source: WorkspaceSource,
    argv: [string, ...string[]],
    executionId: string,
    _limits: {
      deadlineMs: number;
      commandTimeoutMs: number;
      maxOutputBytes: number;
      headroomMs: number;
    },
  ) {
    const result = await this.exec(projectId, source, argv);
    return {
      executionId,
      status: "terminal" as const,
      commandStatus: result.timed_out ? "timed_out" : "exited",
      activity: "settled" as const,
      executionOutcome: result.execution_outcome,
      exitCode: result.exit_code,
      signal: null,
      outputFailure: false,
      truncated: result.truncated,
      stdout: result.stdout,
      stderr: result.stderr,
      stdoutCursor: new TextEncoder().encode(result.stdout).byteLength,
      stderrCursor: new TextEncoder().encode(result.stderr).byteLength,
    };
  }
  async inspectExecution(): Promise<never> {
    throw new Error("Fixture command inspection unavailable");
  }
  async cancelExecution(): Promise<never> {
    throw new Error("Fixture command cancellation unavailable");
  }
  async checkpointContinuityPosition() {
    return { generation: "019b0000-0000-7000-8000-000000000000", activity: 0 };
  }
  async coverCheckpointContinuity() {
    return true;
  }
  private files = new Map<string, Uint8Array>();
  private preparedCheckpoint: {
    message?: string;
    sha: string;
    branch: string;
  } | null = null;
  private captures = new Map<string, SourceBackupReceipt>();
  public checkpoints: { message?: string; sha: string; timestamp: number }[] =
    [];
  public commandsRun: string[][] = [];
  public nextExecTimedOut = false;
  public nextEnsureDatabaseNotEnabled = false;
  public nextReadError: Error | null = null;

  constructor(initialFiles: Record<string, string> = DEFAULT_FIXTURE_FILES) {
    this.reset(initialFiles);
  }

  reset(initialFiles: Record<string, string> = DEFAULT_FIXTURE_FILES): void {
    this.files.clear();
    this.verificationImage = null;
    this.preparedCheckpoint = null;
    this.captures.clear();
    this.checkpoints = [];
    this.commandsRun = [];
    this.nextExecTimedOut = false;
    this.nextEnsureDatabaseNotEnabled = false;
    this.nextReadError = null;
    const encoder = new TextEncoder();
    for (const [path, content] of Object.entries(initialFiles)) {
      this.files.set(normalizePath(path), encoder.encode(content));
    }
  }

  getFile(path: string): string {
    const bytes = this.files.get(normalizePath(path));
    if (!bytes) {
      throw new Error(`Fixture file not found: ${path}`);
    }
    return new TextDecoder().decode(bytes);
  }

  setFile(path: string, content: string): void {
    this.files.set(normalizePath(path), new TextEncoder().encode(content));
  }

  hasFile(path: string): boolean {
    return this.files.has(normalizePath(path));
  }

  async inspect(_projectId: string): Promise<WorkspaceState> {
    return {
      status: "ready",
      branch: "vibeeasy/dev",
      head_sha: "head_0192458a001",
      dev_process_id: "proc_dev_01",
      dev_process_pid: 1234,
      dev_process_port: 3000,
      compute: "available",
      source: "ready",
      dev_process: "running",
      semantic_process: "not_running",
      command: { status: "idle" },
      observed_at: 123,
    };
  }

  async ensure(
    _projectId: string,
    _source: WorkspaceSource,
  ): Promise<WorkspaceState> {
    if (this.nextEnsureDatabaseNotEnabled) {
      this.nextEnsureDatabaseNotEnabled = false;
      throw new VibeEasyError("project.database_not_enabled");
    }
    return this.inspect(_projectId);
  }

  async prepareLocalCheckpoint(
    _projectId: string,
    source: WorkspaceSource,
    message?: string,
  ): Promise<{
    commitSha: string;
    wasRunning: boolean;
    databaseUsed: boolean;
  }> {
    const sha = "a".repeat(40);
    this.preparedCheckpoint = { message, sha, branch: source.branch };
    return { commitSha: sha, wasRunning: true, databaseUsed: true };
  }

  async captureSource(_projectId: string, operationId: string) {
    const prepared = this.preparedCheckpoint;
    if (!prepared) throw new Error("fixture_checkpoint_not_prepared");
    const capture = {
      record: {
        id: crypto.randomUUID(),
        dir: "/workspace/project" as const,
        size: 10,
        sha256: "b".repeat(64),
        format: "tar+zstd/1" as const,
      },
      commit_sha: prepared.sha,
    };
    this.captures.set(operationId, { status: "ready", ...capture });
    return capture;
  }

  async inspectSourceCapture(_projectId: string, operationId: string) {
    return this.captures.get(operationId) ?? null;
  }

  async verifySource(_projectId: string, sha: string) {
    if (this.preparedCheckpoint?.sha !== sha)
      throw new Error("fixture_source_mismatch");
  }

  async restoreSource(
    _projectId: string,
    _record: SourceBackupRecord,
    _sha: string,
  ): Promise<void> {
    throw new Error("AX restore is outside the fixture boundary");
  }

  recordFinalizedCheckpoint() {
    const prepared = this.preparedCheckpoint;
    if (!prepared) throw new Error("fixture_checkpoint_not_prepared");
    this.checkpoints.push({
      message: prepared.message,
      sha: prepared.sha,
      timestamp: Date.now(),
    });
  }

  async resumeAfterCheckpoint(): Promise<void> {}

  async exec(
    _projectId: string,
    _source: WorkspaceSource,
    argv: [string, ...string[]],
  ): Promise<{
    exit_code: number;
    stdout: string;
    stderr: string;
    timed_out: boolean;
    execution_outcome: "completed" | "unknown";
    truncated: boolean;
  }> {
    this.commandsRun.push([...argv]);
    if (this.nextExecTimedOut) {
      this.nextExecTimedOut = false;
      return {
        exit_code: -1,
        stdout: "",
        stderr: "",
        timed_out: true,
        execution_outcome: "unknown",
        truncated: false,
      };
    }
    if (argv[0] === "node" && argv[3] === NATIVE_VERIFICATION_EXAMPLE) {
      // Scripted ordering/image transport only; 429/431 own actual native Chromium.
      this.verificationImage = {
        path: "run-fixture/result.png",
        bytes: new Uint8Array([1, 2, 3]),
        mime_type: "image/png",
        width: 640,
        height: 480,
      };
      return {
        exit_code: 0,
        stdout: "run-fixture/result.png",
        stderr: "",
        timed_out: false,
        execution_outcome: "completed",
        truncated: false,
      };
    }
    if (
      argv[0] === "rm" &&
      argv[2] === "/workspace/.vibeeasy/verification/run-fixture"
    )
      this.verificationImage = null;
    const cmd = argv.join(" ");

    if (cmd === "npm test" || cmd === "vitest run") {
      // Check if tests pass based on math.ts / index.ts state
      const math = this.getFile("src/math.ts");
      if (math.includes("SYNTAX_ERROR") || math.includes("FAIL_TEST")) {
        return {
          exit_code: 1,
          stdout: "",
          stderr: "AssertionError: expected add(1, 2) to equal 3",
          timed_out: false,
          execution_outcome: "completed",
          truncated: false,
        };
      }
      return {
        exit_code: 0,
        stdout: "✓ src/index.test.ts (2 tests passed)\nTest Files 1 passed (1)",
        stderr: "",
        timed_out: false,
        execution_outcome: "completed",
        truncated: false,
      };
    }

    if (cmd === "npm run build" || cmd === "tsc") {
      return {
        exit_code: 0,
        stdout: "Build succeeded.",
        stderr: "",
        timed_out: false,
        execution_outcome: "completed",
        truncated: false,
      };
    }

    return {
      exit_code: 0,
      stdout: `Executed: ${cmd}`,
      stderr: "",
      timed_out: false,
      execution_outcome: "completed",
      truncated: false,
    };
  }

  public verificationImage: Awaited<ReturnType<WorkspaceRuntime["readImage"]>> =
    null;
  async readImage(_projectId: string, path: string) {
    return this.verificationImage?.path === path
      ? this.verificationImage
      : null;
  }

  async readFile(
    _projectId: string,
    _source: WorkspaceSource,
    path: string,
  ): Promise<Uint8Array | null> {
    if (this.nextReadError) {
      const error = this.nextReadError;
      this.nextReadError = null;
      throw error;
    }
    const key = normalizePath(path);
    const bytes = this.files.get(key);
    if (!bytes) return null;
    return bytes;
  }

  async writeFile(
    _projectId: string,
    _source: WorkspaceSource,
    path: string,
    bytes: Uint8Array,
  ): Promise<void> {
    const key = normalizePath(path);
    this.files.set(key, bytes);
  }

  async listFiles(_projectId: string, _source: WorkspaceSource, path?: string) {
    const prefix = path ? `${normalizePath(path)}/` : "";
    const entries = new Map<
      string,
      { path: string; is_dir: boolean; size: number }
    >();
    for (const [filePath, bytes] of this.files.entries()) {
      if (!filePath.startsWith(prefix)) continue;
      const rest = filePath.slice(prefix.length);
      const child = rest.split("/")[0];
      if (!child) continue;
      const is_dir = rest.includes("/");
      entries.set(prefix + child, {
        path: prefix + child,
        is_dir,
        size: is_dir ? 0 : bytes.byteLength,
      });
    }
    return { files: [...entries.values()], truncated: false };
  }

  async logs(_appId: string): Promise<{
    process_id: string | null;
    stdout: string;
    stderr: string;
    truncated: boolean;
    status: string;
  }> {
    return {
      process_id: "proc_dev_01",
      stdout: "Vite dev server running at http://localhost:3000\n",
      stderr: "",
      truncated: false,
      status: "running",
    };
  }

  async processes(_appId: string): Promise<
    Array<{
      id: string;
      pid: number;
      state: string;
      command: string[];
      cwd: string;
    }>
  > {
    return [
      {
        id: "proc_dev_01",
        pid: 1234,
        state: "running",
        command: ["npm", "run", "dev"],
        cwd: "/workspace/project",
      },
    ];
  }
}

/** Capabilities the headless IDE needs from its development workspace runtime. */
import type { WorkspaceListResult } from "@vibeeasy/contracts";
import type {
  SourceBackupReceipt,
  SourceBackupRecord,
} from "../development-source-backups/record.js";
import type { IOperationDeadline } from "./operation-deadline.js";
export interface DevelopmentDbRecovery {
  restore(
    projectId: string,
    remoteSha: string,
    deadline?: IOperationDeadline,
  ): Promise<void>;
}
export type WorkspaceSource = {
  branch: string;
} & (
  | {
      repository_full_name: string;
      repository_id: number;
      template?: never;
    }
  | {
      repository_full_name?: never;
      repository_id?: never;
      template: {
        versionId: string;
        sourceRef: string;
        bootstrapAllowed: boolean;
      };
    }
);

export interface WorkspaceState {
  status: "ready" | "cold" | "stopped";
  branch: string;
  head_sha: string | null;
  dev_process_id: string | null;
  dev_process_pid: number | null;
  dev_process_port: number | null;
  timings_ms?: {
    container_ready_ms: number;
    git_policy_ms: number;
    git_hydrate_ms: number;
    dependency_install_ms: number;
    dev_server_ready_ms: number;
    orchestration_ms: number;
    ensure_total_ms: number;
    warm_path: boolean;
  };
}

export interface WorkspaceRuntime {
  inspect(projectId: string): Promise<WorkspaceState>;
  ensure(projectId: string, source: WorkspaceSource): Promise<WorkspaceState>;
  prepareLocalCheckpoint(
    projectId: string,
    source: WorkspaceSource,
    message?: string,
    deadline?: IOperationDeadline,
  ): Promise<{ commitSha: string; wasRunning: boolean }>;
  publishPreparedCheckpoint(
    projectId: string,
    sha: string,
    deadline?: IOperationDeadline,
  ): Promise<{ commit_sha: string; branch: string }>;
  resumeAfterCheckpoint(
    projectId: string,
    wasRunning: boolean,
    deadline?: IOperationDeadline,
  ): Promise<void>;
  exec(
    projectId: string,
    source: WorkspaceSource,
    argv: [string, ...string[]],
    limits?: {
      deadlineMs: number;
      commandTimeoutMs: number;
      maxOutputBytes: number;
      headroomMs: number;
    },
  ): Promise<{
    exit_code: number;
    stdout: string;
    stderr: string;
    timed_out: boolean;
    execution_outcome: "completed" | "unknown";
    truncated: boolean;
  }>;
  readFile(
    projectId: string,
    source: WorkspaceSource,
    path: string,
  ): Promise<Uint8Array>;
  writeFile(
    projectId: string,
    source: WorkspaceSource,
    path: string,
    bytes: Uint8Array,
  ): Promise<void>;
  listFiles(
    projectId: string,
    source: WorkspaceSource,
    path?: string,
  ): Promise<WorkspaceListResult>;
  logs(
    projectId: string,
    maxOutputBytes?: number,
  ): Promise<{
    process_id: string | null;
    stdout: string;
    stderr: string;
    truncated: boolean;
    status: string;
  }>;
  processes(projectId: string): Promise<
    Array<{
      id: string;
      pid: number;
      state: string;
      command: string[];
      cwd: string;
    }>
  >;
}

/** Internal source durability capability; callers own authorization, lease and writer quiescence. */
export interface WorkspaceSourceRuntime {
  inspectSourceCapture(
    projectId: string,
    operationId: string,
  ): Promise<SourceBackupReceipt | null>;
  captureSource(
    projectId: string,
    operationId: string,
    message?: string,
    deadline?: IOperationDeadline,
  ): Promise<{
    record: SourceBackupRecord;
    commit_sha: string;
  }>;
  restoreSource(
    projectId: string,
    record: SourceBackupRecord,
    expectedSha: string,
    deadline?: IOperationDeadline,
  ): Promise<void>;
  verifySource(
    projectId: string,
    expectedSha: string,
    deadline?: IOperationDeadline,
  ): Promise<void>;
}

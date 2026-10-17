/** Capabilities the headless IDE needs from its development workspace runtime. */
import type {
  WorkspaceImageResult,
  WorkspaceListResult,
} from "@vibeeasy/contracts";
import type {
  SourceBackupReceipt,
  SourceBackupRecord,
} from "../development-source-backups/record.js";
import type { CommandInspection } from "../sandbox/native-io.js";
import type { IOperationDeadline } from "./operation-deadline.js";
export interface DevelopmentDbRecovery {
  restore(
    projectId: string,
    sourceSha: string,
    deadline?: IOperationDeadline,
  ): Promise<void>;
}
export type WorkspaceSource = {
  branch: string;
  databaseEnabled: boolean;
  accountsEnabled: boolean;
  template: {
    versionId: string;
    sourceRef: string;
    bootstrapAllowed: boolean;
    /** Trusted admission provenance; omitted legacy evidence fails closed. */
    continuityBootstrapAllowed?: boolean;
  };
  checkpoint?: {
    record: SourceBackupRecord;
    commitSha: string;
    checkpointId?: string;
  };
};

export interface WorkspaceState {
  status: "ready" | "cold" | "stopped" | "unknown";
  branch: string;
  head_sha: string | null;
  /** Incomplete passive observation never establishes process availability. */
  observation_failed?: boolean;
  compute?: "cold" | "starting" | "available" | "unknown";
  source?: "ready" | "cold" | "unknown";
  semantic_process?: "running" | "not_running" | "unknown";
  dev_process?: "running" | "not_running" | "unknown";
  command?: { status: "idle" | "active" | "unknown"; execution_id?: string };
  observed_at?: number;
  observation_error?: string;
  source_error?: string;
  dev_process_error?: string;
  semantic_process_error?: string;
  command_error?: string;
  last_execution?: {
    execution_id: string;
    status: "running" | "terminal" | "unavailable" | "saturated" | "unknown";
    command_status?: string;
    activity?: "active" | "settled" | "unknown";
    execution_outcome?: "completed" | "unknown";
    truncated?: boolean;
    reason?: string;
  };
  dev_process_id: string | null;
  dev_process_pid: number | null;
  dev_process_port: number | null;
  timings_ms?: {
    container_ready_ms: number;
    source_hydrate_ms: number;
    dependency_install_ms: number;
    dev_server_ready_ms: number;
    orchestration_ms: number;
    ensure_total_ms: number;
    warm_path: boolean;
  };
}

export interface WorkspaceRuntime {
  startExec(
    projectId: string,
    source: WorkspaceSource,
    argv: [string, ...string[]],
    executionId: string,
    limits: {
      deadlineMs: number;
      commandTimeoutMs: number;
      maxOutputBytes: number;
      headroomMs: number;
    },
  ): Promise<CommandInspection>;
  inspectExecution(
    projectId: string,
    executionId: string,
    cursor: { stdoutCursor: number; stderrCursor: number },
    waitMs: number,
    signal?: AbortSignal,
  ): Promise<CommandInspection>;
  cancelExecution(
    projectId: string,
    executionId: string,
  ): Promise<CommandInspection>;
  readImage(
    projectId: string,
    path: string,
  ): Promise<(WorkspaceImageResult & { bytes: Uint8Array }) | null>;
  inspect(projectId: string): Promise<WorkspaceState>;
  ensure(
    projectId: string,
    source: WorkspaceSource,
    startDevelopmentProcess?: boolean,
  ): Promise<WorkspaceState>;
  prepareLocalCheckpoint(
    projectId: string,
    source: WorkspaceSource,
    message?: string,
    deadline?: IOperationDeadline,
    /** Resolve exact durable recovery source only if local preparation is absent. */
    recoverSource?: () => Promise<WorkspaceSource>,
  ): Promise<{ commitSha: string; wasRunning: boolean; databaseUsed: boolean }>;
  resumeAfterCheckpoint(
    projectId: string,
    wasRunning: boolean,
    deadline: IOperationDeadline | undefined,
    source: WorkspaceSource,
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
  ): Promise<Uint8Array | null>;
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
  checkpointContinuityPosition(
    projectId: string,
    deadline?: IOperationDeadline,
  ): Promise<{ generation: string; activity: number }>;
  coverCheckpointContinuity(
    projectId: string,
    position: { generation: string; activity: number },
    checkpoint: {
      checkpointId: string;
      backupId: string;
      commitSha: string;
      archiveSha256: string;
    },
    deadline?: IOperationDeadline,
  ): Promise<boolean>;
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

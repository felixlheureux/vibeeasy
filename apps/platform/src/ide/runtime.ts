/** Capabilities the headless IDE needs from its development workspace runtime. */
export interface WorkspaceSource {
  repository_full_name: string;
  branch: string;
  repository_id: number;
  template_snapshot?: {
    backup_handle: unknown;
    runtime_compatibility_version: number;
  };
  project_snapshot?: {
    source_sha: string;
    dependency_fingerprint: string;
    backup_handle: unknown;
    runtime_compatibility_version: number;
  };
}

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
    bootstrap_path?:
      | "warm"
      | "template"
      | "project_snapshot"
      | "git_fallback"
      | "git";
    template_restore_ms?: number;
    project_snapshot_restore_ms?: number;
  };
}

/** Privileged control of disposable physical compute behind a logical workspace. */
export interface WorkspaceComputeControl {
  destroy(projectId: string): Promise<void>;
}

export interface WorkspaceRuntime {
  inspect(projectId: string): Promise<WorkspaceState>;
  ensure(projectId: string, source: WorkspaceSource): Promise<WorkspaceState>;
  checkpoint(
    projectId: string,
    source: WorkspaceSource,
    message?: string,
  ): Promise<{ commit_sha: string; branch: string }>;
  createCheckpointSnapshot(
    projectId: string,
    source: WorkspaceSource,
    commitSha: string,
  ): Promise<{
    backup_handle: unknown;
    dependency_fingerprint: string;
    runtime_compatibility_version: number;
  }>;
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
  ): Promise<Array<{ path: string; is_dir: boolean; size: number }>>;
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

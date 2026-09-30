/** Internal-only snapshot contract. SQL and object keys never cross a public adapter. */
import type { IOperationDeadline } from "../ide/operation-deadline.js";
export interface SqlArtifact {
  readonly sizeBytes: number;
  readonly sha256: string;
  readonly stream: ReadableStream<Uint8Array>;
  cleanup(): Promise<void>;
}

export interface DevelopmentDbSnapshotRuntime {
  exportSql(
    projectId: string,
    maxBytes: number,
    deadline?: IOperationDeadline,
  ): Promise<SqlArtifact>;
  stageVerifiedSql(
    projectId: string,
    stream: ReadableStream<Uint8Array>,
    sizeBytes: number,
    sha256: string,
    maxBytes: number,
    deadline?: IOperationDeadline,
  ): Promise<{ path: string; cleanup(): Promise<void> }>;
}

export interface SnapshotObject {
  readonly sizeBytes: number;
  readonly sha256: string;
  readonly formatVersion: number;
}

export interface DevelopmentDbSnapshotStore {
  putIfAbsent(
    key: string,
    stream: ReadableStream<Uint8Array>,
    expected: SnapshotObject,
    maxBytes: number,
    timeoutMs: number,
  ): Promise<void>;
  head(key: string): Promise<SnapshotObject | null>;
  get(key: string): Promise<{
    object: SnapshotObject;
    stream: ReadableStream<Uint8Array>;
  } | null>;
}

import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import {
  MAX_FILE_BYTES,
  MAX_LIST_BYTES,
  MAX_LIST_ENTRIES,
  type WorkspaceListResult,
  WorkspaceListResultSchema,
} from "@vibeeasy/contracts";
import { VibeEasyError } from "../errors.js";
import type { IOperationDeadline } from "./deadlines.js";
import { LIST_DIRECTORY_SCRIPT } from "./directory-list-script.js";
import type { SandboxIo } from "./native-io.js";
import {
  PROJECT_DIR,
  requireCommandCompletion,
  runCommand,
} from "./processes.js";

export function resolveWorkspacePath(relativePath: string): string {
  if (
    relativePath.includes("\0") ||
    relativePath.startsWith("/") ||
    relativePath.split("/").includes(".git")
  ) {
    throw new VibeEasyError("request.validation_failed");
  }

  const clean = relativePath.replace(/^\/+/, "");
  const segments = clean.split("/").filter((s) => s !== "" && s !== ".");
  const resolved: string[] = [];
  for (const seg of segments) {
    if (seg === "..") {
      if (resolved.length === 0) {
        throw new VibeEasyError("request.validation_failed");
      }
      resolved.pop();
    } else {
      resolved.push(seg);
    }
  }

  const sub = resolved.join("/");
  return sub ? `${PROJECT_DIR}/${sub}` : PROJECT_DIR;
}

export async function readWorkspaceFile(
  sandbox: SandboxIo,
  relativePath: string,
  deadline?: IOperationDeadline,
): Promise<Uint8Array> {
  const fullPath = resolveWorkspacePath(relativePath);
  const bytes = await sandbox.readSource(
    fullPath,
    MAX_FILE_BYTES,
    deadline?.deadlineMs ??
      Date.now() + DEFAULT_RUNTIME_CONFIG.workspace.commandTimeoutMs,
  );
  if (bytes === null) throw new VibeEasyError("request.not_found");
  return bytes;
}

function areByteArraysEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

const DEPENDENCY_FILES = new Set([
  "package.json",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
]);

export async function writeWorkspaceFile(
  sandbox: SandboxIo,
  relativePath: string,
  content: Uint8Array,
  deadline?: IOperationDeadline,
): Promise<void> {
  const fullPath = resolveWorkspacePath(relativePath);
  const deadlineMs =
    deadline?.deadlineMs ??
    Date.now() + DEFAULT_RUNTIME_CONFIG.workspace.commandTimeoutMs;
  const existing = await sandbox.readSource(
    fullPath,
    MAX_FILE_BYTES,
    deadlineMs,
  );
  if (existing === null || !areByteArraysEqual(existing, content))
    await sandbox.writeSource(fullPath, content, deadlineMs);
  const fileName = relativePath.split("/").pop() ?? "";
  if (DEPENDENCY_FILES.has(fileName)) {
    const markerPath = "/workspace/.vibeeasy-prepared.json";
    const marker = await sandbox.readFile(
      markerPath,
      MAX_FILE_BYTES,
      deadlineMs,
    );
    if (marker !== null) {
      const parsed = JSON.parse(new TextDecoder().decode(marker));
      if (
        typeof parsed !== "object" ||
        parsed === null ||
        Array.isArray(parsed)
      )
        throw new VibeEasyError("workspace.unavailable", {
          cause: new Error("prepared_marker_invalid"),
        });
      await sandbox.writeFile(
        markerPath,
        new TextEncoder().encode(
          JSON.stringify({ ...parsed, dependencies: false }),
        ),
        deadlineMs,
      );
    }
  }
}

export async function listWorkspaceFiles(
  sandbox: SandboxIo,
  relativePath: string = "",
  options?: { timeoutMs: number; deadline: IOperationDeadline },
): Promise<WorkspaceListResult> {
  const fullPath = resolveWorkspacePath(relativePath);
  const path =
    fullPath === PROJECT_DIR ? "" : fullPath.slice(PROJECT_DIR.length + 1);
  const result = await runCommand(
    sandbox,
    [
      "node",
      "-e",
      LIST_DIRECTORY_SCRIPT,
      PROJECT_DIR,
      path,
      String(MAX_LIST_ENTRIES),
      String(MAX_LIST_BYTES),
    ],
    { ...options, maxOutputBytes: MAX_LIST_BYTES },
  );
  requireCommandCompletion(result);
  if (result.exit_code === 2 && !result.timed_out) {
    throw new VibeEasyError("request.validation_failed");
  }
  if (result.exit_code !== 0 || result.timed_out || result.truncated) {
    throw new VibeEasyError("workspace.unavailable", {
      cause: new Error(
        `directory_listing_failed:${result.exit_code}:${result.timed_out}`,
      ),
    });
  }
  try {
    return WorkspaceListResultSchema.parse(JSON.parse(result.stdout));
  } catch (cause) {
    throw new VibeEasyError("workspace.unavailable", { cause });
  }
}

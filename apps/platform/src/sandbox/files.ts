import type { ISandbox } from "@cloudflare/sandbox";
import {
  MAX_LIST_BYTES,
  MAX_LIST_ENTRIES,
  type WorkspaceListResult,
  WorkspaceListResultSchema,
} from "@vibeeasy/contracts";
import { VibeEasyError } from "../errors.js";
import type { IOperationDeadline } from "./deadlines.js";
import { LIST_DIRECTORY_SCRIPT } from "./directory-list-script.js";
import { PROJECT_DIR, runCommand } from "./processes.js";

export function resolveWorkspacePath(relativePath: string): string {
  if (relativePath.includes("\0")) {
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
  sandbox: ISandbox,
  relativePath: string,
): Promise<Uint8Array> {
  const fullPath = resolveWorkspacePath(relativePath);
  const result = await sandbox.readFile(fullPath, { encoding: "base64" });
  if (!result?.content) {
    return new Uint8Array(0);
  }
  const binary = atob(result.content);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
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
  sandbox: ISandbox,
  relativePath: string,
  content: Uint8Array,
): Promise<void> {
  try {
    const existing = await readWorkspaceFile(sandbox, relativePath);
    if (areByteArraysEqual(existing, content)) {
      return;
    }
  } catch {
    // Existing behavior: proceed to write. Task 114 owns production error classification hardening.
  }

  const fullPath = resolveWorkspacePath(relativePath);
  const lastSlash = fullPath.lastIndexOf("/");
  if (lastSlash > 0) {
    const parentDir = fullPath.substring(0, lastSlash);
    await sandbox.mkdir(parentDir, { recursive: true });
  }

  let binary = "";
  for (let i = 0; i < content.length; i++) {
    const b = content[i];
    if (b !== undefined) {
      binary += String.fromCharCode(b);
    }
  }
  const b64 = btoa(binary);
  await sandbox.writeFile(fullPath, b64, { encoding: "base64" });

  const fileName = relativePath.split("/").pop() ?? "";
  if (DEPENDENCY_FILES.has(fileName)) {
    try {
      await sandbox.deleteFile("/workspace/.vibeeasy-prepared.json");
    } catch {
      // Ignore if marker does not exist
    }
  }
}

export async function listWorkspaceFiles(
  sandbox: ISandbox,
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

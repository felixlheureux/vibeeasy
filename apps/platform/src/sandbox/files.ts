import type { ISandbox } from "@cloudflare/sandbox";
import { VibeEasyError } from "../errors.js";
import { APP_DIR } from "./processes.js";

export function resolveWorkspacePath(relativePath: string): string {
  if (relativePath.includes("\0")) {
    throw new VibeEasyError("request.validation_failed");
  }

  const clean = relativePath.trim().replace(/^\/+/, "");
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
  return sub ? `${APP_DIR}/${sub}` : APP_DIR;
}

export interface WorkspaceFileEntry {
  path: string;
  is_dir: boolean;
  size: number;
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
  // Inspect-and-converge: if file exists and matches desired content, avoid redundant I/O
  try {
    const existing = await readWorkspaceFile(sandbox, relativePath);
    if (areByteArraysEqual(existing, content)) {
      return;
    }
  } catch {
    // File does not exist yet; proceed to write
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
): Promise<WorkspaceFileEntry[]> {
  const fullPath = relativePath ? resolveWorkspacePath(relativePath) : APP_DIR;
  const result = await sandbox.listFiles(fullPath, { recursive: true });
  return (result.files || []).map((f) => ({
    path: f.relativePath,
    is_dir: f.type === "directory",
    size: f.size || 0,
  }));
}

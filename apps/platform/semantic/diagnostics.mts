import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { realpath, stat, readFile } from "node:fs/promises";
import { resolve, relative, sep } from "node:path";

const exec = promisify(execFile);
const SOURCE = /\.(?:ts|tsx|js|jsx)$/;
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
export async function discoverDiagnosticFiles(root: string, scope: "changed" | "workspace", maxFiles: number, deadlineMs: number) {
  root = await realpath(root);
  const run = async (args: string[]) => {
    const { stdout } = await exec("git", args, {
      cwd: root, encoding: "buffer", maxBuffer: 1024 * 1024,
      timeout: Math.max(1, deadlineMs - Date.now()),
    });
    return stdout.toString("utf8").split("\0").filter(Boolean);
  };
  const changed = scope === "changed"
    ? [...await run(["diff", "--no-ext-diff", "--name-only", "-z", "HEAD"]),
       ...await run(["ls-files", "--others", "--exclude-standard", "-z"])]
    : [];
  const structureChanged = changed.some((name) =>
    /(?:^|\/)(?:tsconfig(?:\.[^/]*)?|jsconfig(?:\.[^/]*)?|package)\.json$/.test(name) ||
    /(?:^|\/)(?:pnpm-lock\.yaml|package-lock\.json|yarn\.lock)$/.test(name));
  const names = scope === "workspace" || structureChanged
    ? await run(["ls-files", "--cached", "--others", "--exclude-standard", "-z"])
    : changed;
  const files: { path: string; actual: string }[] = [];
  let truncated = false;
  for (const name of new Set(names)) {
    if (!SOURCE.test(name) || name.split("/").includes("node_modules")) continue;
    if (files.length >= maxFiles) { truncated = true; break; }
    let actual: string;
    try { actual = await realpath(resolve(root, name)); } catch { continue; }
    const path = relative(root, actual);
    if (!path || path === ".." || path.startsWith(`..${sep}`) || path.startsWith("/") || path.split(sep).includes("node_modules")) continue;
    files.push({ path, actual });
  }
  return { files, truncated };
}

function messageText(value: unknown, maxLength: number) {
  let result = "";
  const stack: unknown[] = [value];
  while (stack.length && result.length < maxLength) {
    const part = stack.pop();
    if (typeof part === "string") result += `${result ? " " : ""}${part.slice(0, maxLength - result.length)}`;
    else if (record(part)) {
      if (Array.isArray(part.next)) for (let i = part.next.length - 1; i >= 0; i--) stack.push(part.next[i]);
      if (typeof part.message === "string") stack.push(part.message);
    }
  }
  return result.replace(/\/(?:[^\s'"`:,;()[\]{}<>]+\/)*[^\s'"`:,;()[\]{}<>]+/g, "[path]").slice(0, maxLength);
}

type Diagnostic = { path: string; range: { start: { line: number; character: number }; end: { line: number; character: number } }; severity: "error" | "warning" | "suggestion"; code: number; message: string };
function diagnosticPosition(value: unknown): value is { line: number; offset: number } {
  return record(value) && Number.isSafeInteger(value.line) && (value.line as number) > 0 &&
    Number.isSafeInteger(value.offset) && (value.offset as number) > 0;
}
export function normalizeTsDiagnostics(path: string, bodies: unknown[], maxCount: number, maxMessage: number, maxTextBytes = Number.MAX_SAFE_INTEGER) {
  const diagnostics: Diagnostic[] = [];
  let truncated = false;
  let textBytes = 0;
  for (const body of bodies) {
    if (!Array.isArray(body)) throw new Error("diagnostic_response_invalid");
    for (const item of body) {
      if (diagnostics.length >= maxCount) { truncated = true; break; }
      if (!record(item) || !Number.isSafeInteger(item.code) || (item.code as number) < 0 || !diagnosticPosition(item.startLocation) || !diagnosticPosition(item.endLocation)) continue;
      const message = messageText(item.message, maxMessage);
      const cost = Buffer.byteLength(message);
      if (textBytes + cost > maxTextBytes) { truncated = true; break; }
      textBytes += cost;
      diagnostics.push({ path, range: {
        start: { line: item.startLocation.line, character: item.startLocation.offset },
        end: { line: item.endLocation.line, character: item.endLocation.offset },
      }, severity: item.category === "warning" ? "warning" : item.category === "suggestion" ? "suggestion" : "error",
      code: item.code as number, message });
    }
  }
  return { diagnostics, truncated };
}

export async function readDiagnosticSource(actual: string, maxBytes: number) {
  if ((await stat(actual)).size > maxBytes) return null;
  const bytes = await readFile(actual);
  if (bytes.length > maxBytes) return null;
  return bytes.toString("utf8");
}

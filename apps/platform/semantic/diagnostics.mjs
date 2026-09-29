import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { realpath, stat, readFile } from "node:fs/promises";
import { resolve, relative, sep } from "node:path";

const exec = promisify(execFile);
const SOURCE = /\.(?:ts|tsx|js|jsx)$/;

export async function discoverDiagnosticFiles(root, scope, maxFiles, deadlineMs) {
  root = await realpath(root);
  const run = async (args) => {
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
  const files = [];
  let truncated = false;
  for (const name of new Set(names)) {
    if (!SOURCE.test(name) || name.split("/").includes("node_modules")) continue;
    if (files.length >= maxFiles) { truncated = true; break; }
    let actual;
    try { actual = await realpath(resolve(root, name)); } catch { continue; }
    const path = relative(root, actual);
    if (!path || path === ".." || path.startsWith(`..${sep}`) || path.startsWith("/") || path.split(sep).includes("node_modules")) continue;
    files.push({ path, actual });
  }
  return { files, truncated };
}

function messageText(value, maxLength) {
  let result = "";
  const stack = [value];
  while (stack.length && result.length < maxLength) {
    const part = stack.pop();
    if (typeof part === "string") result += `${result ? " " : ""}${part.slice(0, maxLength - result.length)}`;
    else if (part && typeof part === "object") {
      if (Array.isArray(part.next)) for (let i = part.next.length - 1; i >= 0; i--) stack.push(part.next[i]);
      if (typeof part.message === "string") stack.push(part.message);
    }
  }
  // TypeScript messages can embed provider absolute paths and source literals.
  return result.replace(/\/(?:[^\s'"`:,;()[\]{}<>]+\/)*[^\s'"`:,;()[\]{}<>]+/g, "[path]").slice(0, maxLength);
}

export function normalizeTsDiagnostics(path, bodies, maxCount, maxMessage, maxTextBytes = Number.MAX_SAFE_INTEGER) {
  const diagnostics = [];
  let truncated = false;
  let textBytes = 0;
  for (const body of bodies) {
    if (!Array.isArray(body)) throw new Error("diagnostic_response_invalid");
    for (const item of body) {
      if (diagnostics.length >= maxCount) { truncated = true; break; }
      const start = item?.startLocation;
      const end = item?.endLocation;
      if (!Number.isSafeInteger(item?.code) || !start || !end ||
          !Number.isSafeInteger(start.line) || !Number.isSafeInteger(start.offset) ||
          !Number.isSafeInteger(end.line) || !Number.isSafeInteger(end.offset)) continue;
      const message = messageText(item.message, maxMessage);
      const cost = Buffer.byteLength(message);
      if (textBytes + cost > maxTextBytes) { truncated = true; break; }
      textBytes += cost;
      diagnostics.push({ path, range: {
        start: { line: start.line, character: start.offset },
        end: { line: end.line, character: end.offset },
      }, severity: item.category === "warning" ? "warning" : item.category === "suggestion" ? "suggestion" : "error",
      code: item.code, message });
    }
  }
  return { diagnostics, truncated };
}

export async function readDiagnosticSource(actual, maxBytes) {
  if ((await stat(actual)).size > maxBytes) return null;
  const bytes = await readFile(actual);
  if (bytes.length > maxBytes) return null;
  return bytes.toString("utf8");
}

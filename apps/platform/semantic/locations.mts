import { realpath } from "node:fs/promises";
import { relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

export interface SemanticPosition { line: number; character: number }
export interface SemanticRange { start: SemanticPosition; end: SemanticPosition }
export interface PublicLocation { path: string; range: SemanticRange }
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function position(value: unknown): value is SemanticPosition {
  return record(value) && Number.isSafeInteger(value.line) && (value.line as number) >= 0 && (value.line as number) < Number.MAX_SAFE_INTEGER &&
    Number.isSafeInteger(value.character) && (value.character as number) >= 0 && (value.character as number) < Number.MAX_SAFE_INTEGER;
}
/** Convert a complete LSP result into a bounded, Project-owned public result. */
export async function normalizeLocations(raw: unknown, root: string, maxLocations: number, canonicalize: (path: string) => Promise<string> = realpath) {
  const locations: PublicLocation[] = [];
  let truncated = false;
  let external_omitted = 0;
  const canonicalPaths = new Map<string, string>();
  const entries: unknown[] = raw == null ? [] : Array.isArray(raw) ? raw : [raw];
  for (const entry of entries) {
    const uri = record(entry) ? entry.targetUri ?? entry.uri : undefined;
    const range = record(entry) ? entry.targetSelectionRange ?? entry.range : undefined;
    if (typeof uri !== "string" || !record(range) || !record(range.start) || !record(range.end)) throw new Error("invalid_semantic_location");
    let file: string;
    try {
      const sourcePath = fileURLToPath(uri);
      if (!canonicalPaths.has(sourcePath)) canonicalPaths.set(sourcePath, await canonicalize(sourcePath));
      file = canonicalPaths.get(sourcePath)!;
    } catch { external_omitted++; continue; }
    const path = relative(root, file);
    if (!path || path === ".." || path.startsWith(`..${sep}`) || path.startsWith("/") || path.split(sep).includes("node_modules")) { external_omitted++; continue; }
    if (!position(range.start) || !position(range.end)) throw new Error("invalid_semantic_range");
    if (locations.length >= maxLocations) { truncated = true; continue; }
    const oneBased = (p: SemanticPosition) => ({ line: p.line + 1, character: p.character + 1 });
    locations.push({ path, range: { start: oneBased(range.start), end: oneBased(range.end) } });
  }
  return { locations, truncated, external_omitted };
}

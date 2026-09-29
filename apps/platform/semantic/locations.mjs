import { realpath } from "node:fs/promises";
import { relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

/** Convert a complete LSP result into a bounded, Project-owned public result. */
export async function normalizeLocations(raw, root, maxLocations, canonicalize = realpath) {
  const locations = [];
  let truncated = false;
  let external_omitted = 0;
  const canonicalPaths = new Map();
  const entries = raw == null ? [] : Array.isArray(raw) ? raw : [raw];
  for (const entry of entries) {
    const uri = entry?.targetUri ?? entry?.uri;
    const range = entry?.targetSelectionRange ?? entry?.range;
    if (typeof uri !== "string" || !range?.start || !range?.end) throw new Error("invalid_semantic_location");
    let file;
    try {
      const sourcePath = fileURLToPath(uri);
      if (!canonicalPaths.has(sourcePath)) canonicalPaths.set(sourcePath, await canonicalize(sourcePath));
      file = canonicalPaths.get(sourcePath);
    } catch { external_omitted++; continue; }
    const path = relative(root, file);
    if (!path || path === ".." || path.startsWith(`..${sep}`) || path.startsWith("/") || path.split(sep).includes("node_modules")) { external_omitted++; continue; }
    if (![range.start, range.end].every((p) => Number.isSafeInteger(p.line) && p.line >= 0 && Number.isSafeInteger(p.character) && p.character >= 0)) throw new Error("invalid_semantic_range");
    if (locations.length >= maxLocations) { truncated = true; continue; }
    const position = (p) => ({ line: p.line + 1, character: p.character + 1 });
    locations.push({ path, range: { start: position(range.start), end: position(range.end) } });
  }
  return { locations, truncated, external_omitted };
}

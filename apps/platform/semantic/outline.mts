import type { SemanticPosition, SemanticRange } from "./locations.mts";

type SymbolResult = { name: string; kind: string; container: string | null; range: SemanticRange };
type Frame = { nodes: unknown[]; index: number; container: string | null; depth: number };
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function position(value: unknown): value is SemanticPosition {
  return record(value) && Number.isSafeInteger(value.line) && (value.line as number) >= 0 && (value.line as number) < Number.MAX_SAFE_INTEGER &&
    Number.isSafeInteger(value.character) && (value.character as number) >= 0 && (value.character as number) < Number.MAX_SAFE_INTEGER;
}
/** Traverse the provider tree without materializing a flattened symbol list. */
export function normalizeSymbols(nodes: unknown, path: string, uri: string, limits: {
  maxSymbols: number; maxNameLength: number; maxDepth: number; maxTextBytes: number; kinds: readonly string[];
}) {
  if (nodes != null && !Array.isArray(nodes)) throw new Error("invalid_semantic_symbol");
  const { maxSymbols, maxNameLength, maxDepth, maxTextBytes, kinds } = limits;
  const symbols: SymbolResult[] = [];
  const stack: Frame[] = Array.isArray(nodes) ? [{ nodes, index: 0, container: null, depth: 1 }] : [];
  let truncated = false;
  let textBytes = 0;
  while (stack.length) {
    const frame = stack[stack.length - 1]!;
    if (frame.index >= frame.nodes.length) { stack.pop(); continue; }
    if (symbols.length >= maxSymbols) { truncated = true; break; }
    const node: unknown = frame.nodes[frame.index++];
    const container = frame.container;
    if (!record(node) || typeof node.name !== "string" || !Number.isInteger(node.kind)) continue;
    const location = record(node.location) ? node.location : undefined;
    if (location?.uri && location.uri !== uri) throw new Error("outside_workspace_symbol");
    const range = node.range ?? location?.range;
    if (!record(range) || !position(range.start) || !position(range.end)) continue;
    const name = node.name.slice(0, maxNameLength);
    const cost = Buffer.byteLength(name) + (container ? Buffer.byteLength(container) : 0);
    if (textBytes + cost > maxTextBytes) { truncated = true; break; }
    textBytes += cost;
    const oneBased = (p: SemanticPosition) => ({ line: p.line + 1, character: p.character + 1 });
    symbols.push({ name, kind: kinds[(node.kind as number) - 1] ?? "other", container, range: { start: oneBased(range.start), end: oneBased(range.end) } });
    if (Array.isArray(node.children) && node.children.length) {
      if (frame.depth >= maxDepth) truncated = true;
      else stack.push({ nodes: node.children, index: 0, container: name, depth: frame.depth + 1 });
    }
  }
  return { path, symbols, truncated };
}

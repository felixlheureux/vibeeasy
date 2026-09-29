/** Traverse the provider tree without materializing a flattened symbol list. */
export function normalizeSymbols(nodes, path, uri, limits) {
  const { maxSymbols, maxNameLength, maxDepth, maxTextBytes, kinds } = limits;
  const symbols = [];
  const stack = Array.isArray(nodes) ? [{ nodes, index: 0, container: null, depth: 1 }] : [];
  let truncated = false;
  let textBytes = 0;
  while (stack.length) {
    const frame = stack[stack.length - 1];
    if (frame.index >= frame.nodes.length) { stack.pop(); continue; }
    if (symbols.length >= maxSymbols) { truncated = true; break; }
    const node = frame.nodes[frame.index++];
    const container = frame.container;
    if (!node || typeof node.name !== "string" || !Number.isInteger(node.kind)) continue;
    if (node.location?.uri && node.location.uri !== uri) throw new Error("outside_workspace_symbol");
    const range = node.range ?? node.location?.range;
    if (!range?.start || !range?.end) continue;
    const name = node.name.slice(0, maxNameLength);
    const cost = Buffer.byteLength(name) + (container ? Buffer.byteLength(container) : 0);
    if (textBytes + cost > maxTextBytes) { truncated = true; break; }
    textBytes += cost;
    const position = (p) => ({ line: p.line + 1, character: p.character + 1 });
    symbols.push({ name, kind: kinds[node.kind - 1] ?? "other", container, range: { start: position(range.start), end: position(range.end) } });
    if (Array.isArray(node.children) && node.children.length) {
      if (frame.depth >= maxDepth) truncated = true;
      else stack.push({ nodes: node.children, index: 0, container: name, depth: frame.depth + 1 });
    }
  }
  return { path, symbols, truncated };
}

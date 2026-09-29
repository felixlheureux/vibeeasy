export function normalizeSymbols(
  nodes: unknown,
  path: string,
  uri: string,
  limits: {
    maxSymbols: number;
    maxNameLength: number;
    maxDepth: number;
    maxTextBytes: number;
    kinds: string[];
  },
): {
  path: string;
  symbols: Array<{ name: string; kind: string; container: string | null }>;
  truncated: boolean;
};

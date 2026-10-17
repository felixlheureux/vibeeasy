/** Complete-tree persistence policy. Git ignore/index state never changes this decision. */
const generatedDirectories = new Set([
  "node_modules",
  ".wrangler",
  ".vite",
  ".cache",
  ".data",
  ".pnpm-store",
  ".turbo",
  ".git",
]);
const captureDirectories = new Set([".vibeeasy-source-capture"]);
const rootGeneratedDirectories = new Set([
  "dist",
  "build",
  ".next",
  ".astro",
  "coverage",
]);
const secretNames = new Set([
  ".env",
  ".env.local",
  ".env.development",
  ".env.production",
  ".env.test",
  ".dev.vars",
  ".dev.vars.local",
]);

export type SourcePathDecision =
  | { include: true }
  | { include: false; category: "generated" | "capture" | "secret" | "git" };

/** Call only after manifest path validation; every matching directory excludes its subtree. */
export function sourcePathDecision(path: string): SourcePathDecision {
  const parts = path.split("/");
  for (const part of parts.slice(0, -1)) {
    if (part === ".git") return { include: false, category: "git" };
    if (captureDirectories.has(part))
      return { include: false, category: "capture" };
    if (generatedDirectories.has(part))
      return { include: false, category: "generated" };
  }
  if (rootGeneratedDirectories.has(parts[0] ?? "") && parts.length > 1)
    return { include: false, category: "generated" };
  const basename = parts.at(-1) ?? "";
  if (basename === ".git") return { include: false, category: "git" };
  if (captureDirectories.has(basename))
    return { include: false, category: "capture" };
  if (
    secretNames.has(basename) ||
    basename.startsWith(".dev.vars.") ||
    (basename.startsWith(".env.") && basename !== ".env.example")
  )
    return { include: false, category: "secret" };
  return { include: true };
}

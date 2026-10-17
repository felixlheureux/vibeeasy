import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Image cache inputs come from the same immutable artifact as Project hydration.
// This directory is build-only; it never becomes a Project source root.
const source = process.argv[2];
if (!source) throw new Error("Retained template artifact path is missing");
const artifact: unknown = JSON.parse(readFileSync(source, "utf8"));
function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
const item = record(artifact);
if (!item) throw new Error("Retained template artifact is invalid");
const files = record(item.files ?? item);
if (!files) throw new Error("Retained template artifact files are invalid");
const directory = mkdtempSync(join(tmpdir(), "vibeeasy-template-cache-"));
try {
  for (const name of ["pnpm-lock.yaml", "pnpm-workspace.yaml"]) {
    const content = files[name];
    if (typeof content !== "string" || !content.length)
      throw new Error(`Retained template artifact is missing ${name}`);
    writeFileSync(join(directory, name), content);
  }
  execFileSync("corepack", ["pnpm", "fetch", "--store-dir", "/pnpm/store"], {
    cwd: directory,
    stdio: "inherit",
  });
} finally {
  rmSync(directory, { recursive: true, force: true });
}

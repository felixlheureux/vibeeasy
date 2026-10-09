import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Image cache inputs come from the same immutable artifact as Project hydration.
// This directory is build-only; it never becomes a Project source root.
const artifact = JSON.parse(readFileSync(process.argv[2], "utf8"));
const files = artifact.files ?? artifact;
const directory = mkdtempSync(join(tmpdir(), "vibeeasy-template-cache-"));
try {
  for (const name of ["pnpm-lock.yaml", "pnpm-workspace.yaml"]) {
    if (typeof files[name] !== "string" || !files[name].length)
      throw new Error(`Retained template artifact is missing ${name}`);
    writeFileSync(join(directory, name), files[name]);
  }
  execFileSync("corepack", ["pnpm", "fetch", "--store-dir", "/pnpm/store"], {
    cwd: directory,
    stdio: "inherit",
  });
} finally {
  rmSync(directory, { recursive: true, force: true });
}

import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEFAULT_QUOTA_POLICY } from "@vibeeasy/config";
import { afterEach, expect, it } from "vitest";
import {
  collect,
  command,
  materialize,
  readBuildMigrations,
} from "../apps/platform/build-tooling/runner.mjs";

import { MIGRATION_LIMITS } from "../apps/platform/src/deployments/migration-bundle.js";

const directories: string[] = [];
afterEach(() => {
  for (const path of directories.splice(0))
    rmSync(path, { recursive: true, force: true });
});
const limits = DEFAULT_QUOTA_POLICY.deployments;
function fixture() {
  const parent = mkdtempSync(join(tmpdir(), "deployment-build-"));
  directories.push(parent);
  const root = join(parent, "source"),
    target = join(parent, "build");
  mkdirSync(root);
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({
      packageManager: "pnpm@12.5.1",
      engines: { node: "24.x" },
      scripts: { build: "vite build" },
    }),
  );
  writeFileSync(join(root, "pnpm-lock.yaml"), "lockfileVersion: '9.0'");
  const git = (...args: string[]) =>
    execFileSync("git", args, {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  git("init", "-b", "vibeeasy/dev");
  git("add", ".");
  git(
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=f@example.invalid",
    "commit",
    "-m",
    "source",
  );
  return { root, target, sha: git("rev-parse", "HEAD").trim() };
}
it("materializes only exact committed bytes and excludes untracked secrets", () => {
  const f = fixture();
  writeFileSync(join(f.root, ".dev.vars"), "SECRET=not-a-build-input");
  materialize(f.root, f.target, f.sha, limits, Date.now() + 5000);
  expect(() =>
    execFileSync("cat", [join(f.target, ".dev.vars")], { stdio: "pipe" }),
  ).toThrow();
});
it.each(["changed", "symlink", "sha", "command", "lockfile"])(
  "rejects %s input before customer code",
  (kind) => {
    const f = fixture();
    if (kind === "changed") writeFileSync(join(f.root, "package.json"), "{}");
    if (kind === "symlink") {
      rmSync(join(f.root, "pnpm-lock.yaml"));
      symlinkSync("/etc/passwd", join(f.root, "pnpm-lock.yaml"));
    }
    if (kind === "command")
      writeFileSync(
        join(f.root, "package.json"),
        JSON.stringify({ scripts: { build: "arbitrary" } }),
      );
    if (kind === "lockfile") rmSync(join(f.root, "pnpm-lock.yaml"));
    expect(() =>
      materialize(
        f.root,
        f.target,
        kind === "sha" ? "0".repeat(40) : f.sha,
        limits,
        Date.now() + 5000,
      ),
    ).toThrow();
  },
);
it("bounds output and execution under one deadline without returning customer logs", async () => {
  const f = fixture();
  await expect(
    command(
      [process.execPath, "-e", "console.log('x'.repeat(4096))"],
      f.root,
      Date.now() + 5000,
      10,
    ),
  ).rejects.toThrow();
  await expect(
    command(
      [process.execPath, "-e", "setInterval(()=>{},1)"],
      f.root,
      Date.now() + 50,
      1024,
    ),
  ).rejects.toThrow();
});
it("collects modules/assets but rejects links, missing output and artifact bounds", () => {
  const f = fixture();
  const worker = join(f.root, "dist/worker"),
    assets = join(f.root, "dist/client");
  mkdirSync(worker, { recursive: true });
  mkdirSync(assets);
  writeFileSync(
    join(worker, "wrangler.json"),
    JSON.stringify({ main: "index.js", compatibility_date: "2026-09-18" }),
  );
  writeFileSync(join(worker, "index.js"), "export default {};");
  writeFileSync(join(assets, "index.html"), "exact checkpoint");
  expect(collect(f.root, limits).assets[0].path).toBe("index.html");
  expect(() =>
    collect(f.root, { ...limits, maxBuildArtifactBytes: 1 }),
  ).toThrow();
  symlinkSync("/etc/passwd", join(assets, "leak"));
  expect(() => collect(f.root, limits)).toThrow();
});

it("source-only build accepts absent migrations while DB-backed input remains strict", () => {
  const f = fixture();
  const input = {
    sha: f.sha,
    migrationLimits: MIGRATION_LIMITS,
    deadlineMs: Date.now() + 5000,
  };
  expect(
    readBuildMigrations(f.root, { ...input, databaseRequired: false }),
  ).toEqual([]);
  expect(() =>
    readBuildMigrations(f.root, { ...input, databaseRequired: true }),
  ).toThrow();
});

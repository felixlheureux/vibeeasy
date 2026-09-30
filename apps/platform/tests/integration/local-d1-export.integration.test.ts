import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const root = mkdtempSync(join(tmpdir(), "vibeeasy-d1-export-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));
const wrangler = resolve(
  import.meta.dirname,
  "../../node_modules/.bin/wrangler",
);
const config = JSON.stringify({
  name: "snapshot-fixture",
  compatibility_date: "2026-09-21",
  main: "src/index.ts",
  d1_databases: [
    {
      binding: "DB",
      database_name: "vibeeasy-local",
      database_id: "00000000-0000-0000-0000-000000000000",
      remote: false,
    },
  ],
});

function project(name: string) {
  const dir = join(root, name);
  const state = join(dir, "state");
  const adapter = join(dir, "export-context");
  mkdirSync(state, { recursive: true });
  mkdirSync(join(adapter, ".wrangler"), { recursive: true });
  symlinkSync(state, join(adapter, ".wrangler", "state"), "dir");
  const configPath = join(adapter, "wrangler.jsonc");
  writeFileSync(configPath, config);
  return { dir, state, configPath };
}

function run(args: string[]) {
  execFileSync(wrangler, args, {
    cwd: root,
    env: { ...process.env, CI: "true", CLOUDFLARE_SEND_METRICS: "false" },
    timeout: 30_000,
    stdio: "pipe",
  });
}

describe("pinned Wrangler local D1 export compatibility", () => {
  it("exports the explicit state, round-trips SQL, and isolates Projects", () => {
    const a = project("a");
    const b = project("b");
    run([
      "d1",
      "execute",
      "DB",
      "--local",
      `--persist-to=${a.state}`,
      `--config=${a.configPath}`,
      "--command=CREATE TABLE notes (body TEXT); INSERT INTO notes VALUES ('project-a-marker');",
    ]);

    const aSql = join(a.dir, "snapshot.sql");
    run([
      "d1",
      "export",
      "DB",
      "--local",
      `--config=${a.configPath}`,
      `--output=${aSql}`,
    ]);
    expect(readFileSync(aSql, "utf8")).toContain("project-a-marker");

    const bSql = join(b.dir, "before.sql");
    run([
      "d1",
      "export",
      "DB",
      "--local",
      `--config=${b.configPath}`,
      `--output=${bSql}`,
    ]);
    expect(readFileSync(bSql, "utf8")).not.toContain("project-a-marker");

    run([
      "d1",
      "execute",
      "DB",
      "--local",
      `--persist-to=${b.state}`,
      `--config=${b.configPath}`,
      `--file=${aSql}`,
    ]);
    const after = join(b.dir, "after.sql");
    run([
      "d1",
      "export",
      "DB",
      "--local",
      `--config=${b.configPath}`,
      `--output=${after}`,
    ]);
    expect(readFileSync(after, "utf8")).toContain("project-a-marker");
  }, 120_000);
});

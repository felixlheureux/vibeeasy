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
  return execFileSync(wrangler, args, {
    cwd: root,
    env: { ...process.env, CI: "true", CLOUDFLARE_SEND_METRICS: "false" },
    timeout: 30_000,
    stdio: "pipe",
  }).toString();
}

function query(configPath: string, sql: string): Record<string, unknown>[] {
  const output = run([
    "d1",
    "execute",
    "DB",
    "--local",
    `--config=${configPath}`,
    "--json",
    `--command=${sql}`,
  ]);
  const parsed: unknown = JSON.parse(output);
  if (!Array.isArray(parsed) || !Array.isArray(parsed[0]?.results))
    throw new Error("Unexpected pinned Wrangler JSON result");
  return parsed[0].results;
}

describe("pinned Wrangler local D1 export compatibility", () => {
  it("exports the explicit state, round-trips SQL, and isolates Projects", () => {
    const a = project("a");
    const b = project("b");
    const starterMigration = resolve(
      import.meta.dirname,
      "../../../../templates/starter/migrations/0000_right_captain_britain.sql",
    );
    run([
      "d1",
      "execute",
      "DB",
      "--local",
      `--persist-to=${a.state}`,
      `--config=${a.configPath}`,
      `--file=${starterMigration}`,
    ]);
    run([
      "d1",
      "execute",
      "DB",
      "--local",
      `--persist-to=${a.state}`,
      `--config=${a.configPath}`,
      "--command=INSERT INTO notes (text) VALUES ('project-a-marker');",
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
    expect(query(b.configPath, "SELECT text FROM notes")).toEqual([
      { text: "project-a-marker" },
    ]);
  }, 120_000);

  it("round-trips supported schema, text, NULL, and safe INTEGER boundaries", () => {
    const source = project("supported-source");
    const target = project("supported-target");
    run([
      "d1",
      "execute",
      "DB",
      "--local",
      `--config=${source.configPath}`,
      "--command=CREATE TABLE values_fixture (id INTEGER PRIMARY KEY, value TEXT); CREATE INDEX values_fixture_value_idx ON values_fixture(value); CREATE TABLE audit (id INTEGER); CREATE TRIGGER values_fixture_insert AFTER INSERT ON values_fixture BEGIN INSERT INTO audit VALUES (new.id); END; INSERT INTO values_fixture VALUES (-9007199254740991, 'negative boundary'); INSERT INTO values_fixture VALUES (9007199254740991, NULL);",
    ]);
    const sql = join(source.dir, "supported.sql");
    run([
      "d1",
      "export",
      "DB",
      "--local",
      `--config=${source.configPath}`,
      `--output=${sql}`,
    ]);
    run([
      "d1",
      "execute",
      "DB",
      "--local",
      `--config=${target.configPath}`,
      `--file=${sql}`,
    ]);
    expect(
      query(
        target.configPath,
        "SELECT id, value FROM values_fixture ORDER BY id",
      ),
    ).toEqual([
      { id: -Number.MAX_SAFE_INTEGER, value: "negative boundary" },
      { id: Number.MAX_SAFE_INTEGER, value: null },
    ]);
    expect(
      query(
        target.configPath,
        "SELECT type, name FROM sqlite_schema WHERE name IN ('values_fixture_value_idx', 'values_fixture_insert') ORDER BY name",
      ),
    ).toEqual([
      { type: "trigger", name: "values_fixture_insert" },
      { type: "index", name: "values_fixture_value_idx" },
    ]);
    expect(
      query(target.configPath, "SELECT id FROM audit ORDER BY id"),
    ).toEqual([
      { id: -Number.MAX_SAFE_INTEGER },
      { id: Number.MAX_SAFE_INTEGER },
    ]);
  }, 120_000);

  it("detects an FTS virtual table using only a boolean schema query", () => {
    const source = project("virtual-source");
    run([
      "d1",
      "execute",
      "DB",
      "--local",
      `--config=${source.configPath}`,
      "--command=CREATE VIRTUAL TABLE search USING fts5(body);",
    ]);
    expect(
      query(
        source.configPath,
        "SELECT 1 AS unsupported FROM pragma_table_list WHERE type = 'virtual' LIMIT 1",
      ),
    ).toEqual([{ unsupported: 1 }]);
  }, 120_000);
});

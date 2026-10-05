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
import { afterEach, expect, it } from "vitest";
import {
  readBundle,
  validateCompatibility,
} from "../apps/platform/migration-tooling/runner.mjs";
import { MIGRATION_LIMITS } from "../apps/platform/src/deployments/migration-bundle.js";

const directories: string[] = [];
afterEach(() => {
  for (const directory of directories.splice(0))
    rmSync(directory, { recursive: true, force: true });
});
function fixture() {
  const root = mkdtempSync(join(tmpdir(), "vibeeasy-migration-source-"));
  directories.push(root);
  mkdirSync(join(root, "migrations"));
  writeFileSync(
    join(root, "migrations/0001_notes.sql"),
    "CREATE TABLE notes(id integer PRIMARY KEY AUTOINCREMENT, text text);",
  );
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
    "user.email=fixture@example.invalid",
    "commit",
    "-m",
    "fixture",
  );
  return { root, sha: git("rev-parse", "HEAD").trim() };
}
it("reads exact committed regular SQL with no config or executable source", () => {
  const f = fixture();
  const bundle = readBundle(
    f.root,
    f.sha,
    MIGRATION_LIMITS,
    Date.now() + 5_000,
  );
  expect(bundle).toHaveLength(1);
  writeFileSync(join(f.root, "wrangler.jsonc"), "malicious config");
  expect(
    readBundle(f.root, f.sha, MIGRATION_LIMITS, Date.now() + 5_000),
  ).toEqual(bundle);
});
it.each(["modified", "symlink", "directory", "bytes", "sha"])(
  "rejects %s source before provider work",
  (kind) => {
    const f = fixture();
    const file = join(f.root, "migrations/0001_notes.sql");
    if (kind === "modified") writeFileSync(file, "CREATE TABLE other(id);");
    if (kind === "symlink") {
      rmSync(file);
      symlinkSync("/etc/passwd", file);
    }
    if (kind === "directory") mkdirSync(join(f.root, "migrations/extra"));
    expect(() =>
      readBundle(
        f.root,
        kind === "sha" ? "a".repeat(40) : f.sha,
        kind === "bytes"
          ? { ...MIGRATION_LIMITS, fileBytes: 1 }
          : MIGRATION_LIMITS,
        Date.now() + 5_000,
      ),
    ).toThrow();
  },
);
it("permits new tables/indexes without changing old tables or importing development rows", () => {
  validateCompatibility([
    {
      name: "0001_old.sql",
      sql: "CREATE TABLE old(id integer primary key, text text);",
    },
    {
      name: "0002_new.sql",
      sql: "CREATE TABLE new(id integer primary key, value text); CREATE INDEX new_value ON new(value);",
    },
  ]);
});
it.each([
  "DROP TABLE old;",
  "ALTER TABLE old ADD COLUMN extra text;",
  "DELETE FROM old;",
  "INSERT INTO old VALUES(1,'dev');",
  "CREATE UNIQUE INDEX old_unique ON old(text);",
  "PRAGMA writable_schema=ON;",
  "ATTACH DATABASE '/tmp/other' AS other;",
  "CREATE TRIGGER t AFTER INSERT ON old BEGIN DELETE FROM old; END;",
  "CREATE TABLE new AS SELECT * FROM old;",
  "CREATE TABLE d1_migrations(id);",
  "CREATE VIRTUAL TABLE f USING fts5(text);",
  "SELECT randomblob(100000000);",
])("SQLite denies unsupported production SQL: %s", (sql) => {
  expect(() =>
    validateCompatibility([
      {
        name: "0001_old.sql",
        sql: "CREATE TABLE old(id integer primary key,text text);",
      },
      { name: "0002_unsafe.sql", sql },
    ]),
  ).toThrow("migration_runner_rejected");
});

import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, expect, it, vi } from "vitest";
import {
  diagnosticFrame,
  inspectLedger,
  parseMigrationInput,
  readBundle,
  runOfficialCf,
  validateCompatibility,
} from "../apps/platform/migration-tooling/runner.mts";
import { MIGRATION_LIMITS } from "../apps/platform/src/deployments/migration-bundle.js";
import { projectPrivateError } from "../apps/platform/src/errors.js";
import {
  MIGRATION_DIAGNOSTIC_BYTES,
  migrationDiagnostic,
} from "../apps/platform/src/sandbox/migration-diagnostic.js";

it("dispatches only validated private migration actions", () => {
  const deadlineMs = Date.now() + 5000;
  const valid = [
    {
      action: "read",
      sha: "a".repeat(40),
      limits: { count: 0, fileBytes: 0, totalBytes: 0 },
      deadlineMs,
    },
    { action: "ledger", databaseId: "db", limit: 0, deadlineMs },
    {
      action: "apply",
      databaseId: "db",
      files: [{ name: "0001.sql", sql: "SELECT 1" }],
      deadlineMs,
    },
  ] as const;
  for (const input of valid)
    expect(
      parseMigrationInput({ ...input, ignored: "wire-extension" }),
    ).toEqual(input);
  for (const input of [
    { ...valid[0], sha: null },
    { ...valid[0], limits: { count: -1, fileBytes: 0, totalBytes: 0 } },
    { ...valid[1], limit: 1.5 },
    { ...valid[1], databaseId: null },
    { ...valid[2], files: [{ name: "0001.sql", sql: 42 }] },
    { ...valid[2], deadlineMs: Number.MAX_SAFE_INTEGER + 1 },
    { action: "unknown", deadlineMs },
  ])
    expect(() => parseMigrationInput(input)).toThrow();
});
const directories: string[] = [];
it("preserves SQLite rejection and helper cleanup as separate framed failures", () => {
  const close = DatabaseSync.prototype.close;
  const cleanup = vi
    .spyOn(DatabaseSync.prototype, "close")
    .mockImplementation(function (this: DatabaseSync) {
      close.call(this);
      throw Object.assign(new Error("owned helper cleanup rejection"), {
        code: "EIO",
      });
    });
  try {
    let failure: unknown;
    try {
      validateCompatibility([{ name: "0001_bad.sql", sql: "SELECT 1;" }]);
    } catch (error) {
      failure = error;
    }
    const evidence = projectPrivateError(
      migrationDiagnostic(new TextEncoder().encode(diagnosticFrame(failure))),
    ).evidence;
    expect(evidence.nodes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          fields: expect.objectContaining({
            phase: "migration.compatibility",
            code: "ERR_SQLITE_ERROR",
            errno: 23,
          }),
        }),
        expect.objectContaining({
          fields: expect.objectContaining({
            phase: "migration.cleanup",
            code: "EIO",
          }),
        }),
      ]),
    );
  } finally {
    cleanup.mockRestore();
  }
});
const credentials = {
  accountId: "1".repeat(32),
  apiToken: "synthetic-token-canary",
};
const providerId = "11111111-1111-4111-8111-111111111111";
function cliFixture(script: string) {
  const root = mkdtempSync(join(tmpdir(), "vibeeasy-migration-cli-"));
  directories.push(root);
  const cli = join(root, "cli.cjs");
  writeFileSync(cli, script);
  return cli;
}
function cliEvidence(script: string) {
  try {
    runOfficialCf(
      cliFixture(script),
      credentials,
      providerId,
      () => [],
      Date.now() + 5000,
    );
    throw new Error("Expected CLI failure");
  } catch (error) {
    return projectPrivateError(
      migrationDiagnostic(new TextEncoder().encode(diagnosticFrame(error))),
    ).evidence;
  }
}
it("retains actual spawn deadline category before the fixture can execute SQL", () => {
  try {
    runOfficialCf(
      cliFixture("while (true) {}"),
      credentials,
      providerId,
      () => [],
      Date.now(),
    );
    throw new Error("Expected spawn deadline");
  } catch (error) {
    const evidence = projectPrivateError(
      migrationDiagnostic(new TextEncoder().encode(diagnosticFrame(error))),
    ).evidence;
    expect(evidence.nodes[0]).toMatchObject({
      message: "Migration child process could not complete (SIGTERM)",
      fields: { phase: "migration.cli", code: "ETIMEDOUT" },
    });
  }
});
it("retains actual CLI exit/provider code without provider bodies, SQL, data or credentials", () => {
  const evidence = cliEvidence(
    `process.stderr.write('Status code: 403\\nBody: '+JSON.stringify({errors:[{code:7500,message:'synthetic-token-canary CREATE TABLE SQL_CANARY(id); RESULT_CANARY'}]})); process.exitCode=7;`,
  );
  expect(evidence.nodes[0]).toMatchObject({
    message: "Official migration CLI exited unsuccessfully",
    fields: { phase: "migration.cli", code: 7500, status: 403, exit_code: 7 },
  });
  expect(JSON.stringify(evidence)).not.toMatch(
    /synthetic-token-canary|SQL_CANARY|RESULT_CANARY|CREATE TABLE/,
  );
});
it("retains CLI JSON parse phase and actual zero exit without echoing malformed data", () => {
  const evidence = cliEvidence(
    "process.stdout.write('SQL_CANARY invalid JSON');",
  );
  expect(evidence.nodes[0]).toMatchObject({
    message: "Official migration CLI returned malformed JSON",
    fields: { phase: "migration.cli", exit_code: 0 },
  });
  expect(JSON.stringify(evidence)).not.toContain("SQL_CANARY");
});
it("retains bounded child-process output-limit failure instead of a generic rejection", () => {
  const evidence = cliEvidence("process.stdout.write('x'.repeat(256*1024));");
  expect(evidence.nodes[0]?.fields).toMatchObject({
    phase: "migration.cli",
    code: "ENOBUFS",
  });
});
it("rejects malformed official ledger rows without leaking provider data", () => {
  const cli = cliFixture(`
    const sql = process.argv.join(' ');
    process.stdout.write(JSON.stringify([{ success: true, results: [
      { name: sql.includes('sqlite_master') ? 'd1_migrations' : 'SQL_CANARY', secret: 'synthetic-token-canary' }
    ] }]));
  `);
  let failure: unknown;
  try {
    inspectLedger(
      cli,
      credentials,
      providerId,
      MIGRATION_LIMITS.count,
      Date.now() + 5000,
    );
  } catch (error) {
    failure = error;
  }
  expect(failure).toBeInstanceOf(Error);
  const evidence = projectPrivateError(
    migrationDiagnostic(new TextEncoder().encode(diagnosticFrame(failure))),
  ).evidence;
  expect(JSON.stringify(evidence)).not.toMatch(
    /SQL_CANARY|synthetic-token-canary/,
  );
});
it("emits compatibility evidence from the actual runner child before official apply", () => {
  const result = spawnSync(
    process.execPath,
    [
      "--disable-warning=ExperimentalWarning",
      "apps/platform/migration-tooling/runner.mts",
    ],
    {
      input: JSON.stringify({
        action: "apply",
        databaseId: providerId,
        files: [{ name: "0001_bad.sql", sql: "SELECT 'SQL_CANARY';" }],
        deadlineMs: Date.now() + 5000,
      }),
      encoding: "utf8",
      maxBuffer: MIGRATION_DIAGNOSTIC_BYTES,
    },
  );
  expect(result.status).toBe(1);
  const evidence = projectPrivateError(
    migrationDiagnostic(new TextEncoder().encode(result.stderr)),
  ).evidence;
  expect(evidence.nodes[0]).toMatchObject({
    message: "SQLite rejected production migration compatibility",
    fields: { phase: "migration.compatibility", code: "ERR_SQLITE_ERROR" },
  });
  expect(result.stdout).toBe("");
  expect(result.stderr).not.toContain("SQL_CANARY");
});
it("rejects malformed child input before SQL or CLI work without echoing it", () => {
  const result = spawnSync(
    process.execPath,
    ["apps/platform/migration-tooling/runner.mts"],
    {
      input: JSON.stringify({
        action: "apply",
        files: [{ name: "0001_bad.sql", sql: { secret: "SQL_CANARY" } }],
        deadlineMs: Date.now() + 5000,
      }),
      encoding: "utf8",
      maxBuffer: MIGRATION_DIAGNOSTIC_BYTES,
    },
  );
  expect(result.status).toBe(1);
  const evidence = projectPrivateError(
    migrationDiagnostic(new TextEncoder().encode(result.stderr)),
  ).evidence;
  expect(evidence.nodes[0]?.fields).toMatchObject({ phase: "migration.cli" });
  expect(result.stdout).toBe("");
  expect(result.stderr).not.toContain("SQL_CANARY");
});
it.each([
  "{",
  "x".repeat(MIGRATION_DIAGNOSTIC_BYTES + 1),
  JSON.stringify({
    version: 1,
    failures: [{ phase: "apply_again", reason: "SQL_CANARY" }],
  }),
])(
  "rejects malformed, oversized and untrusted diagnostic framing without echoing it",
  (value) => {
    expect(() => migrationDiagnostic(new TextEncoder().encode(value))).toThrow(
      /Migration diagnostic/,
    );
  },
);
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

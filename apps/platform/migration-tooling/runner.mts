import { spawnSync } from "node:child_process";
import {
  closeSync,
  constants as fsConstants,
  fstatSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  opendirSync,
  openSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { constants, DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";

// The image has no repository packages. This is the private structural input
// consumed from the deployment bundle's checked JSON contract.
interface MigrationFile {
  name: string;
  sql: string;
}

interface Limits {
  count: number;
  fileBytes: number;
  totalBytes: number;
}
interface Credentials {
  accountId: string;
  apiToken: string;
}
interface DiagnosticFrame {
  phase: string;
  reason: string;
  code: string | null;
  sqlite_code: number | null;
  provider_code: number | null;
  status: number | null;
  exit_code: number | null;
  signal: string | null;
}
type FramedError = Error & { frames: DiagnosticFrame[] };
type ProcessResult = {
  stderr?: string | Buffer;
  status: number | null;
  signal: NodeJS.Signals | null;
};

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
function frames(value: unknown): DiagnosticFrame[] | null {
  const candidate = record(value)?.frames;
  return Array.isArray(candidate) && candidate.every(isFrame)
    ? candidate
    : null;
}
function isFrame(value: unknown): value is DiagnosticFrame {
  const item = record(value);
  return (
    !!item &&
    typeof item.phase === "string" &&
    typeof item.reason === "string" &&
    (item.code === null || typeof item.code === "string") &&
    (item.sqlite_code === null || typeof item.sqlite_code === "number") &&
    (item.provider_code === null || typeof item.provider_code === "number") &&
    (item.status === null || typeof item.status === "number") &&
    (item.exit_code === null || typeof item.exit_code === "number") &&
    (item.signal === null || typeof item.signal === "string")
  );
}
function requiredRecord(value: unknown): Record<string, unknown> {
  const item = record(value);
  if (!item) failure();
  return item;
}
function requiredString(value: unknown): string {
  if (typeof value !== "string") failure();
  return value;
}
function requiredInteger(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0)
    failure();
  return value;
}
function requiredFiles(value: unknown): MigrationFile[] {
  if (!Array.isArray(value)) failure();
  return value.map((entry: unknown) => {
    const file = requiredRecord(entry);
    return { name: requiredString(file.name), sql: requiredString(file.sql) };
  });
}
function requiredLimits(value: unknown): Limits {
  const limits = requiredRecord(value);
  return {
    count: requiredInteger(limits.count),
    fileBytes: requiredInteger(limits.fileBytes),
    totalBytes: requiredInteger(limits.totalBytes),
  };
}

// Private protocol: no SQL, result rows, provider bodies or arbitrary stderr text.
function evidence(
  error: unknown,
  phase: string,
  reason: string,
  result?: ProcessResult,
): DiagnosticFrame {
  const details = record(error);
  const code = details?.code;
  const errno = details?.errcode;
  const stderr =
    typeof result?.stderr === "string"
      ? result.stderr
      : (result?.stderr?.toString() ?? "");
  const providerBody = /Body: (\{[\s\S]*\})/.exec(stderr)?.[1];
  let providerCode = null;
  try {
    const body: unknown = JSON.parse(providerBody ?? "null");
    const errors = record(body)?.errors;
    const value = Array.isArray(errors) ? record(errors[0])?.code : undefined;
    if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0)
      providerCode = value;
  } catch {
    /* Unstructured provider text is intentionally omitted. */
  }
  const status = /Status code: ([1-5]\d{2})\b/.exec(stderr);
  return {
    phase,
    reason,
    code:
      typeof code === "string" &&
      /^(?:E[A-Z0-9_]{1,40}|ERR_[A-Z0-9_]{1,40})$/.test(code)
        ? code
        : null,
    sqlite_code: Number.isSafeInteger(errno) ? (errno as number) : null,
    provider_code: providerCode,
    status: status ? Number(status[1]) : null,
    exit_code:
      typeof result?.status === "number" && Number.isInteger(result.status)
        ? result.status
        : null,
    signal:
      result?.signal && /^SIG[A-Z0-9]{1,12}$/.test(result.signal)
        ? result.signal
        : null,
  };
}
function diagnosticError(
  error: unknown,
  phase: string,
  reason: string,
  result?: ProcessResult,
): FramedError {
  const wrapped = new Error("migration_runner_rejected", { cause: error });
  return Object.assign(wrapped, {
    frames: frames(error) ?? [evidence(error, phase, reason, result)],
  });
}
export function diagnosticFrame(error: unknown): string {
  return JSON.stringify({
    version: 1,
    failures: (frames(error) ?? [evidence(error, "input", "rejected")]).slice(
      0,
      4,
    ),
  });
}
function failure(): never {
  throw new Error("migration_runner_rejected");
}
const safeName = (name: string) => /^\d{4}_[a-z0-9_]+\.sql$/.test(name);

/** SQLite parses and authorizes SQL; no regex SQL parser or customer scripts. */
export function validateCompatibility(files: readonly MigrationFile[]): void {
  const db = new DatabaseSync(":memory:", { allowExtension: false });
  let primary: FramedError | undefined;
  try {
    for (const file of files) {
      const created = new Set();
      const indexes = new Set();
      db.setAuthorizer((action, first, second, database) => {
        if (database && database !== "main") return constants.SQLITE_DENY;
        if (action === constants.SQLITE_CREATE_TABLE) {
          if (first === "sqlite_sequence") return constants.SQLITE_OK;
          if (!first || /^(sqlite_|d1_|vibeeasy_)/i.test(first))
            return constants.SQLITE_DENY;
          created.add(first);
          return constants.SQLITE_OK;
        }
        if (action === constants.SQLITE_CREATE_INDEX && created.has(second)) {
          indexes.add(first);
          return constants.SQLITE_OK;
        }
        if (action === constants.SQLITE_REINDEX && indexes.has(first))
          return constants.SQLITE_OK;
        if (action === constants.SQLITE_READ && created.has(first))
          return constants.SQLITE_OK;
        if (
          [
            constants.SQLITE_INSERT,
            constants.SQLITE_UPDATE,
            constants.SQLITE_READ,
          ].includes(action) &&
          first === "sqlite_master"
        )
          return constants.SQLITE_OK;
        return constants.SQLITE_DENY;
      });
      db.exec(file.sql);
    }
  } catch (error) {
    primary = diagnosticError(error, "compatibility", "sqlite");
  }
  try {
    db.close();
  } catch (error) {
    const cleanup = diagnosticError(error, "cleanup", "io");
    if (!primary) throw cleanup;
    const combined = new AggregateError(
      [primary, cleanup],
      "migration_runner_rejected",
      { cause: primary },
    );
    primary = Object.assign(combined, {
      frames: [...primary.frames, ...cleanup.frames],
    });
  }
  if (primary) throw primary;
}

/** Only restored immutable source; plumbing never runs filters, hooks or package scripts. */
export function readBundle(
  root: string,
  sha: string,
  limits: Limits,
  deadlineMs: number,
): MigrationFile[] {
  if (!/^[0-9a-f]{40}$/.test(sha)) failure();
  for (const directory of [root, join(root, ".git"), join(root, "migrations")])
    if (!lstatSync(directory).isDirectory()) failure();
  const git = (...args: string[]): Buffer => {
    const result = spawnSync(
      "git",
      ["--no-replace-objects", "--git-dir", join(root, ".git"), ...args],
      {
        cwd: tmpdir(),
        env: {
          PATH: "/usr/local/bin:/usr/bin:/bin",
          HOME: tmpdir(),
          GIT_CONFIG_NOSYSTEM: "1",
          GIT_CONFIG_GLOBAL: "/dev/null",
          GIT_TERMINAL_PROMPT: "0",
          GIT_NO_LAZY_FETCH: "1",
        },
        maxBuffer: limits.totalBytes * 2,
        timeout: Math.max(1, deadlineMs - Date.now()),
      },
    );
    if (result.error || result.status !== 0)
      throw diagnosticError(
        result.error,
        "source",
        result.error ? "spawn" : "exit",
        result,
      );
    return result.stdout;
  };
  if (git("rev-parse", "HEAD").toString().trim() !== sha) failure();
  const directory = opendirSync(join(root, "migrations"));
  const names: string[] = [];
  try {
    for (;;) {
      const entry = directory.readSync();
      if (entry === null) break;
      if (entry.name === "meta" && entry.isDirectory()) continue;
      if (!entry.isFile() || !safeName(entry.name)) failure();
      names.push(entry.name);
      if (names.length > limits.count) failure();
    }
  } finally {
    directory.closeSync();
  }
  names.sort();
  const tree = git("ls-tree", "-z", sha, "migrations/")
    .toString()
    .split("\0")
    .filter(Boolean);
  const tracked = tree
    .filter((entry) => !entry.endsWith("\tmigrations/meta"))
    .map((entry) => {
      const [mode, , , path] = entry.split(/[ \t]/);
      if (mode !== "100644" && mode !== "100755") failure();
      return path?.slice("migrations/".length);
    })
    .sort();
  if (JSON.stringify(names) !== JSON.stringify(tracked)) failure();
  let total = 0;
  const files = names.map((name) => {
    const fd = openSync(
      join(root, "migrations", name),
      fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW,
    );
    try {
      const stat = fstatSync(fd);
      total += stat.size;
      if (
        !stat.isFile() ||
        stat.nlink !== 1 ||
        stat.size === 0 ||
        stat.size > limits.fileBytes ||
        total > limits.totalBytes
      )
        failure();
      const bytes = readFileSync(fd);
      if (
        bytes.length !== stat.size ||
        !bytes.equals(git("show", `${sha}:migrations/${name}`))
      )
        failure();
      return {
        name,
        sql: new TextDecoder("utf-8", { fatal: true }).decode(bytes),
      };
    } finally {
      closeSync(fd);
    }
  });
  validateCompatibility(files);
  return files;
}

/** cf only runs in a newly created platform directory with platform-owned config. */
export function runOfficialCf(
  cli: string,
  credentials: Credentials,
  databaseId: string,
  args: (directory: string) => string[],
  deadlineMs: number,
): unknown {
  if (
    !/^[0-9a-f-]{36}$/.test(databaseId) ||
    !/^[0-9a-f]{32}$/.test(credentials.accountId) ||
    !credentials.apiToken
  )
    failure();
  const directory = mkdtempSync(join(tmpdir(), "vibeeasy-migration-"));
  let primary: FramedError | undefined;
  let value: unknown;
  try {
    writeFileSync(
      join(directory, "cloudflare.config.ts"),
      `export default { accountId: ${JSON.stringify(credentials.accountId)} };`,
    );
    const result = spawnSync(process.execPath, [cli, ...args(directory)], {
      cwd: directory,
      env: {
        PATH: "/usr/local/bin:/usr/bin:/bin",
        HOME: directory,
        CLOUDFLARE_ACCOUNT_ID: credentials.accountId,
        CLOUDFLARE_API_TOKEN: credentials.apiToken,
        CI: "true",
        CF_SEND_TELEMETRY: "false",
      },
      maxBuffer: 128 * 1024,
      timeout: Math.max(1, deadlineMs - Date.now()),
      encoding: "utf8",
    });
    if (result.error || result.status !== 0)
      throw diagnosticError(
        result.error,
        "cli",
        result.error ? "spawn" : "exit",
        result,
      );
    try {
      value = JSON.parse(result.stdout);
    } catch (error) {
      throw diagnosticError(error, "cli", "parse", result);
    }
  } catch (error) {
    primary = diagnosticError(error, "cli", "io");
  }
  try {
    rmSync(directory, { recursive: true, force: true });
  } catch (error) {
    const cleanup = diagnosticError(error, "cleanup", "io");
    if (!primary) throw cleanup;
    const combined = new AggregateError(
      [primary, cleanup],
      "migration_runner_rejected",
      { cause: primary },
    );
    primary = Object.assign(combined, {
      frames: [...primary.frames, ...cleanup.frames],
    });
  }
  if (primary) throw primary;
  return value;
}
export function applyMigrations(
  cli: string,
  credentials: Credentials,
  databaseId: unknown,
  files: readonly MigrationFile[],
  deadlineMs: number,
): void {
  if (files.some((file) => !safeName(file.name) || file.sql.includes("\0")))
    failure();
  validateCompatibility(files);
  const id = requiredString(databaseId);
  runOfficialCf(
    cli,
    credentials,
    id,
    (directory) => {
      const migrations = join(directory, "migrations");
      mkdirSync(migrations);
      for (const file of files)
        writeFileSync(join(migrations, file.name), file.sql, { mode: 0o600 });
      return [
        "d1",
        "migrations",
        "apply",
        id,
        "--dir",
        migrations,
        "--table",
        "d1_migrations",
      ];
    },
    deadlineMs,
  );
}
export function inspectLedger(
  cli: string,
  credentials: Credentials,
  databaseId: string,
  limit: number,
  deadlineMs: number,
): string[] {
  const query = (sql: string) =>
    runOfficialCf(
      cli,
      credentials,
      databaseId,
      () => ["d1", "query", databaseId, "--sql", sql],
      deadlineMs,
    );
  const results = query(
    "SELECT name FROM sqlite_master WHERE type='table' AND name='d1_migrations'",
  );
  const first = Array.isArray(results) ? record(results[0]) : null;
  if (first?.success !== true || !Array.isArray(first.results)) failure();
  if (first.results.length === 0) return [];
  const ledger = query(
    `SELECT name FROM d1_migrations ORDER BY id LIMIT ${limit + 1}`,
  );
  const entry = Array.isArray(ledger) ? record(ledger[0]) : null;
  const rows = entry?.results;
  const names = Array.isArray(rows)
    ? rows.map((row: unknown) => record(row)?.name)
    : null;
  if (
    entry?.success !== true ||
    names === null ||
    names.length > limit ||
    !names.every(
      (name): name is string => typeof name === "string" && safeName(name),
    ) ||
    new Set(names).size !== names.length
  )
    failure();
  return names;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  let phase = "input";
  try {
    const input: Record<string, unknown> = requiredRecord(
      JSON.parse(readFileSync(0, "utf8")),
    );
    phase =
      input.action === "read"
        ? "source"
        : input.action === "apply" || input.action === "ledger"
          ? "cli"
          : "input";
    let result: unknown;
    if (input.action === "read")
      result = readBundle(
        "/workspace/project",
        requiredString(input.sha),
        requiredLimits(input.limits),
        requiredInteger(input.deadlineMs),
      );
    else {
      const credentials = {
        accountId: process.env.CLOUDFLARE_ACCOUNT_ID ?? "",
        apiToken: process.env.CLOUDFLARE_API_TOKEN ?? "",
      };
      const cli = "/opt/vibeeasy-migrations/node_modules/cf/bin/cf";
      if (input.action === "ledger")
        result = inspectLedger(
          cli,
          credentials,
          requiredString(input.databaseId),
          requiredInteger(input.limit),
          requiredInteger(input.deadlineMs),
        );
      else if (input.action === "apply") {
        applyMigrations(
          cli,
          credentials,
          input.databaseId,
          requiredFiles(input.files),
          requiredInteger(input.deadlineMs),
        );
        result = null;
      } else failure();
    }
    process.stdout.write(JSON.stringify(result));
  } catch (error) {
    process.stderr.write(
      diagnosticFrame(diagnosticError(error, phase, "rejected")),
    );
    process.exitCode = 1;
  }
}

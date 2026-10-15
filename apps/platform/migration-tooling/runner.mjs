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

// Private protocol: no SQL, result rows, provider bodies or arbitrary stderr text.
function evidence(error, phase, reason, result) {
  const code = error?.code;
  const errno = error?.errcode;
  const providerBody = /Body: (\{[\s\S]*\})/.exec(result?.stderr ?? "")?.[1];
  let providerCode = null;
  try {
    const body = JSON.parse(providerBody ?? "null");
    const value = body?.errors?.[0]?.code;
    if (Number.isSafeInteger(value) && value >= 0) providerCode = value;
  } catch {
    /* Unstructured provider text is intentionally omitted. */
  }
  const status = /Status code: ([1-5]\d{2})\b/.exec(result?.stderr ?? "");
  return {
    phase,
    reason,
    code:
      typeof code === "string" &&
      /^(?:E[A-Z0-9_]{1,40}|ERR_[A-Z0-9_]{1,40})$/.test(code)
        ? code
        : null,
    sqlite_code: Number.isSafeInteger(errno) ? errno : null,
    provider_code: providerCode,
    status: status ? Number(status[1]) : null,
    exit_code: Number.isInteger(result?.status) ? result.status : null,
    signal: /^SIG[A-Z0-9]{1,12}$/.test(result?.signal ?? "")
      ? result.signal
      : null,
  };
}
function diagnosticError(error, phase, reason, result) {
  const wrapped = new Error("migration_runner_rejected", { cause: error });
  wrapped.frames = error?.frames ?? [evidence(error, phase, reason, result)];
  return wrapped;
}
export function diagnosticFrame(error) {
  return JSON.stringify({
    version: 1,
    failures: (error?.frames ?? [evidence(error, "input", "rejected")]).slice(
      0,
      4,
    ),
  });
}
const failure = () => {
  throw new Error("migration_runner_rejected");
};
const safeName = (name) => /^\d{4}_[a-z0-9_]+\.sql$/.test(name);

/** SQLite parses and authorizes SQL; no regex SQL parser or customer scripts. */
export function validateCompatibility(files) {
  const db = new DatabaseSync(":memory:", { allowExtension: false });
  let primary;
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
    combined.frames = [...primary.frames, ...cleanup.frames];
    primary = combined;
  }
  if (primary) throw primary;
}

/** Only restored immutable source; plumbing never runs filters, hooks or package scripts. */
export function readBundle(root, sha, limits, deadlineMs) {
  if (!/^[0-9a-f]{40}$/.test(sha)) failure();
  for (const directory of [root, join(root, ".git"), join(root, "migrations")])
    if (!lstatSync(directory).isDirectory()) failure();
  const git = (...args) => {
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
  const names = [];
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
export function runOfficialCf(cli, credentials, databaseId, args, deadlineMs) {
  if (
    !/^[0-9a-f-]{36}$/.test(databaseId) ||
    !/^[0-9a-f]{32}$/.test(credentials.accountId) ||
    !credentials.apiToken
  )
    failure();
  const directory = mkdtempSync(join(tmpdir(), "vibeeasy-migration-"));
  let primary;
  let value;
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
    combined.frames = [...primary.frames, ...cleanup.frames];
    primary = combined;
  }
  if (primary) throw primary;
  return value;
}
export function applyMigrations(
  cli,
  credentials,
  databaseId,
  files,
  deadlineMs,
) {
  if (files.some((file) => !safeName(file.name) || file.sql.includes("\0")))
    failure();
  validateCompatibility(files);
  runOfficialCf(
    cli,
    credentials,
    databaseId,
    (directory) => {
      const migrations = join(directory, "migrations");
      mkdirSync(migrations);
      for (const file of files)
        writeFileSync(join(migrations, file.name), file.sql, { mode: 0o600 });
      return [
        "d1",
        "migrations",
        "apply",
        databaseId,
        "--dir",
        migrations,
        "--table",
        "d1_migrations",
      ];
    },
    deadlineMs,
  );
}
export function inspectLedger(cli, credentials, databaseId, limit, deadlineMs) {
  const query = (sql) =>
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
  if (
    !Array.isArray(results) ||
    !results[0]?.success ||
    !Array.isArray(results[0].results)
  )
    failure();
  if (results[0].results.length === 0) return [];
  const ledger = query(
    `SELECT name FROM d1_migrations ORDER BY id LIMIT ${limit + 1}`,
  );
  const names = ledger[0]?.results?.map((row) => row.name);
  if (
    !ledger[0]?.success ||
    !Array.isArray(names) ||
    names.length > limit ||
    names.some((name) => !safeName(name)) ||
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
    const input = JSON.parse(readFileSync(0, "utf8"));
    phase =
      input.action === "read"
        ? "source"
        : input.action === "apply" || input.action === "ledger"
          ? "cli"
          : "input";
    let result;
    if (input.action === "read")
      result = readBundle(
        "/workspace/project",
        input.sha,
        input.limits,
        input.deadlineMs,
      );
    else {
      const credentials = {
        accountId: process.env.CLOUDFLARE_ACCOUNT_ID,
        apiToken: process.env.CLOUDFLARE_API_TOKEN,
      };
      const cli = "/opt/vibeeasy-migrations/node_modules/cf/bin/cf";
      if (input.action === "ledger")
        result = inspectLedger(
          cli,
          credentials,
          input.databaseId,
          input.limit,
          input.deadlineMs,
        );
      else if (input.action === "apply") {
        applyMigrations(
          cli,
          credentials,
          input.databaseId,
          input.files,
          input.deadlineMs,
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

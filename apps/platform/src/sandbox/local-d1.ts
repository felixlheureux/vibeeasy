import type { ISandbox } from "@cloudflare/sandbox";
import { VibeEasyError } from "../errors.js";
import type { IOperationDeadline } from "./deadlines.js";
import { LOCAL_D1_PERSIST_PATH, PROJECT_DIR, runCommand } from "./processes.js";

// Runs in the Project checkout, where TypeScript is a locked starter dependency.
// Hash only files that affect the local binding or migrations. Keep source and
// SQL out of the command result and platform logs.
const INSPECT_LOCAL_D1 = `
  const fs = require('node:fs');
  const path = require('node:path');
  const crypto = require('node:crypto');
  const ts = require('typescript');
const root = process.cwd();
const configPath = path.join(root, 'wrangler.jsonc');
if (!fs.existsSync(configPath)) { process.stdout.write('none'); process.exit(0); }
const configStat = fs.lstatSync(configPath);
if (!configStat.isFile() || configStat.size > 131072) throw Error('runtime_config_too_large');
const configText = fs.readFileSync(configPath, 'utf8');
  const parsed = ts.parseConfigFileTextToJson(configPath, configText);
  if (parsed.error || !parsed.config || !Array.isArray(parsed.config.d1_databases)) throw Error('invalid_d1_config');
  const bindings = parsed.config.d1_databases.filter((entry) => entry.binding === 'DB');
  if (parsed.config.d1_databases.length !== 1 || bindings.length !== 1 || parsed.config.d1_databases.some((entry) => entry.remote === true)) throw Error('unsafe_d1_binding');
  if (bindings[0].migrations_dir !== 'migrations') throw Error('unsupported_migrations_dir');
  const hash = crypto.createHash('sha256');
  for (const name of ['wrangler.jsonc', 'vite.config.ts']) {
    const file = path.join(root, name);
    if (!fs.existsSync(file)) throw Error('missing_runtime_config');
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.size > 131072) throw Error('runtime_config_too_large');
    hash.update(name).update(fs.readFileSync(file));
  }
const migrations = path.join(root, bindings[0].migrations_dir || 'migrations');
if (!fs.existsSync(migrations)) throw Error('missing_migrations');
if (!fs.lstatSync(migrations).isDirectory()) throw Error('invalid_migrations_dir');
  const names = fs.readdirSync(migrations).filter((name) => name.endsWith('.sql')).sort();
  if (names.length > 256) throw Error('too_many_migrations');
  let total = 0;
  for (const name of names) {
    const file = path.join(migrations, name);
    const stat = fs.lstatSync(file);
    total += stat.size;
    if (!stat.isFile() || total > 4 * 1024 * 1024) throw Error('migrations_too_large');
    hash.update(name).update(fs.readFileSync(file));
  }
  process.stdout.write(hash.digest('hex'));
`;

export async function localD1Fingerprint(
  sandbox: ISandbox,
  deadline?: IOperationDeadline,
): Promise<string | null> {
  const config = await runCommand(
    sandbox,
    ["test", "-f", `${PROJECT_DIR}/wrangler.jsonc`],
    {
      cwd: PROJECT_DIR,
      timeoutMs: deadline?.remainingMs(5_000) ?? 5_000,
      deadline,
      maxOutputBytes: 64,
    },
  );
  if (config.timed_out) {
    throw new VibeEasyError("workspace.outcome_unknown", {
      cause: new Error("local_d1_config_probe_timed_out"),
    });
  }
  if (config.exit_code === 1) return null;
  if (config.exit_code !== 0)
    throw new VibeEasyError("workspace.unavailable", {
      cause: new Error("local_d1_config_probe_failed"),
    });
  const result = await runCommand(sandbox, ["node", "-e", INSPECT_LOCAL_D1], {
    cwd: PROJECT_DIR,
    timeoutMs: deadline?.remainingMs(30_000) ?? 30_000,
    deadline,
    maxOutputBytes: 256,
  });
  if (result.timed_out) {
    throw new VibeEasyError("workspace.outcome_unknown", {
      cause: new Error("local_d1_inspection_timed_out"),
    });
  }
  if (result.exit_code !== 0 || result.truncated) {
    throw new VibeEasyError("workspace.unavailable", {
      cause: new Error("local_d1_config_invalid"),
    });
  }
  const fingerprint = result.stdout.trim();
  if (fingerprint === "none") return null;
  if (!/^[a-f0-9]{64}$/.test(fingerprint)) {
    throw new VibeEasyError("workspace.unavailable", {
      cause: new Error("local_d1_fingerprint_invalid"),
    });
  }
  return fingerprint;
}

export async function applyLocalD1Migrations(
  sandbox: ISandbox,
  deadline?: IOperationDeadline,
): Promise<void> {
  await sandbox.mkdir(LOCAL_D1_PERSIST_PATH, { recursive: true });
  const result = await runCommand(
    sandbox,
    [
      "pnpm",
      "exec",
      "wrangler",
      "d1",
      "migrations",
      "apply",
      "DB",
      "--local",
      `--persist-to=${LOCAL_D1_PERSIST_PATH}`,
    ],
    {
      cwd: PROJECT_DIR,
      env: { CI: "true", CLOUDFLARE_SEND_METRICS: "false" },
      timeoutMs: deadline?.remainingMs(60_000) ?? 60_000,
      deadline,
      maxOutputBytes: 4096,
    },
  );
  if (result.timed_out) {
    throw new VibeEasyError("workspace.outcome_unknown", {
      cause: new Error("local_d1_migration_timed_out"),
    });
  }
  if (result.exit_code !== 0) {
    // Wrangler prints the pending migration name on failure. Retain only a
    // short filename in the private cause; never attach SQL or command output.
    const migrationName = `${result.stdout}\n${result.stderr}`.match(
      /\b[0-9]{4}_[A-Za-z0-9_-]{1,96}\.sql\b/,
    )?.[0];
    throw new VibeEasyError("workspace.unavailable", {
      cause: new Error(
        `local_d1_migration_failed:${migrationName ?? "unknown"}:exit_${result.exit_code}`,
      ),
    });
  }
}

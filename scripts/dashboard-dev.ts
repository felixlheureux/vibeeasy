import { type ChildProcess, spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { connect } from "node:net";
import { resolve } from "node:path";
import {
  assertDashboardDevelopmentSelection,
  dashboardDevelopmentProfile,
  getEnvironmentConfig,
  getSanitizedBaseEnv,
  LOCAL_POSTGRES,
} from "@vibeeasy/config";
import { createConnectedDatabase } from "@vibeeasy/db";
import { Client } from "pg";
import { databaseUp, spawnDatabaseLogFollower } from "./local-db.ts";
import { ServiceOutput } from "./local-dev-output.ts";
import {
  createRun,
  SERVICES,
  type ServiceId,
  serviceSelection,
} from "./local-dev-services.ts";

// Tooling-only bounds. A failed process or unreachable endpoint stops startup.
const STARTUP_DEADLINE_MS = 60_000;
const READY_POLL_MS = 250;
const SHUTDOWN_GRACE_MS = 5_000;
const root = resolve(import.meta.dirname, "..");
const requested = process.argv[2];
if (process.argv.includes("--help")) {
  console.log(
    "dashboard-dev local|cloud [--show dashboard,api,auth] [--mute dashboard,api,auth]",
  );
  process.exit(0);
}
const profile = assertDashboardDevelopmentSelection(requested, process.env);
const selected = dashboardDevelopmentProfile(profile);
console.log(
  `VibeEasy ${profile} development — dashboard URL: ${selected.dashboardUrl}`,
);
const local = getEnvironmentConfig("local");
const children: ChildProcess[] = [];
const readers: ChildProcess[] = [];
const outputs: ServiceOutput[] = [];
let stopping = false;
let restoreTerminal = () => {};
let shown: Set<ServiceId> | undefined;
const muted = new Set<ServiceId>();
for (let i = 3; i < process.argv.length; i++) {
  const flag = process.argv[i];
  if (flag !== "--show" && flag !== "--mute")
    throw new Error(`Unknown option ${flag}`);
  const value = process.argv[++i];
  if (!value || value.startsWith("--"))
    throw new Error(`${flag} requires a service list`);
  const selected = serviceSelection(value, profile);
  if (flag === "--show") shown = selected;
  else for (const id of selected) muted.add(id);
}
let visible = shown ?? serviceSelection(undefined, profile);
for (const id of muted) visible.delete(id);
let runDirectory: string | undefined;

function localDatabaseUrl(value: string): string {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error("DATABASE_URL must be a local PostgreSQL URL");
  }
  if (
    !["postgres:", "postgresql:"].includes(parsed.protocol) ||
    !LOCAL_POSTGRES.hostnames.some(
      (hostname) => hostname === parsed.hostname,
    ) ||
    parsed.port !== String(LOCAL_POSTGRES.port) ||
    parsed.pathname !== `/${LOCAL_POSTGRES.database}`
  )
    throw new Error(
      "DATABASE_URL must target the local vibeeasy-postgres PostgreSQL database on port 5432",
    );
  return value;
}

async function assertPortFree(url: string): Promise<void> {
  const target = new URL(url);
  await new Promise<void>((ok, fail) => {
    const socket = connect(Number(target.port), target.hostname);
    socket.once("connect", () => {
      socket.destroy();
      fail(new Error(`${target.origin} is already in use`));
    });
    socket.once("error", (error: NodeJS.ErrnoException) => {
      if (error.code === "ECONNREFUSED") ok();
      else
        fail(
          new Error(
            `Cannot inspect ${target.origin}: ${error.code ?? "socket error"}`,
          ),
        );
    });
  });
}

async function assertDatabaseAvailable(url: string): Promise<void> {
  const journal = JSON.parse(
    readFileSync(
      resolve(root, "packages/db/migrations/meta/_journal.json"),
      "utf8",
    ),
  ) as { entries: { when: number }[] };
  const handle = await createConnectedDatabase(
    url,
    (connectionString) =>
      new Client({
        connectionString,
        connectionTimeoutMillis: 3_000,
        query_timeout: 3_000,
      }),
  );
  const client = handle.db.$client;
  try {
    const result = await client.query<{ created_at: string }>(
      "SELECT created_at FROM drizzle.__drizzle_migrations ORDER BY created_at",
    );
    if (
      JSON.stringify(result.rows.map((row) => String(row.created_at))) !==
      JSON.stringify(journal.entries.map((entry) => String(entry.when)))
    )
      throw new Error("migration sequence mismatch");
  } catch {
    throw new Error(
      "Local vibeeasy-postgres is unavailable or migrations are incomplete; inspect the database and run pnpm db:migrate explicitly",
    );
  } finally {
    await handle.close().catch(() => {});
  }
}

function start(
  id: Exclude<ServiceId, "db">,
  command: string,
  args: string[],
  env: NodeJS.ProcessEnv,
): ChildProcess {
  if (!runDirectory) throw new Error("Log run was not initialized");
  const child = spawn(command, args, {
    cwd: root,
    env,
    stdio: ["ignore", "pipe", "pipe"],
    detached: true,
  });
  children.push(child);
  const output = new ServiceOutput(id, runDirectory, () => visible.has(id));
  outputs.push(output);
  output.attach(child.stdout, false);
  output.attach(child.stderr, true);
  child.once("error", (error) => {
    if (!stopping) {
      console.error(`${id} could not start: ${error.message}`);
      void shutdown(1);
    }
  });
  child.once("exit", (code, signal) => {
    if (!stopping) {
      console.error(
        `${id} exited before or during dashboard development (${code ?? signal ?? "unknown"})`,
      );
      void shutdown(code ?? 1);
    }
  });
  return child;
}

async function ready(url: string, statuses: number[]): Promise<void> {
  const deadline = Date.now() + STARTUP_DEADLINE_MS;
  while (Date.now() < deadline && !stopping) {
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(2000),
        redirect: "manual",
      });
      if (statuses.includes(response.status)) return;
    } catch {
      /* endpoint still starting */
    }
    await new Promise((resolve) => setTimeout(resolve, READY_POLL_MS));
  }
  if (stopping) throw new Error("A development child exited during startup");
  throw new Error(
    `Timed out waiting for ${new URL(url).origin}; inspect the child output above`,
  );
}

async function shutdown(code: number): Promise<void> {
  if (stopping) return;
  stopping = true;
  restoreTerminal();
  const groups = [...children, ...readers].flatMap((child) =>
    child.pid ? [child.pid] : [],
  );
  const alive = (pid: number) => {
    try {
      process.kill(-pid, 0);
      return true;
    } catch {
      return false;
    }
  };
  for (const pid of groups) {
    try {
      process.kill(-pid, "SIGTERM");
    } catch {
      /* already exited */
    }
  }
  const deadline = Date.now() + SHUTDOWN_GRACE_MS;
  while (groups.some(alive) && Date.now() < deadline)
    await new Promise((resolve) => setTimeout(resolve, 100));
  for (const pid of groups.filter(alive)) {
    try {
      process.kill(-pid, "SIGKILL");
    } catch {
      /* already exited */
    }
  }
  await Promise.all(outputs.map((output) => output.close()));
  process.exitCode = code;
}

process.once("SIGINT", () => {
  void shutdown(130);
});
process.once("SIGTERM", () => {
  void shutdown(143);
});

try {
  const base = getSanitizedBaseEnv(process.env);
  if (profile === "local") {
    const database = localDatabaseUrl(
      process.env.DATABASE_URL || LOCAL_POSTGRES.connectionUrl,
    );
    for (const app of ["auth", "platform"]) {
      if (!existsSync(resolve(root, "apps", app, ".dev.vars")))
        throw new Error(
          `Missing apps/${app}/.dev.vars for local Worker startup`,
        );
    }
    await Promise.all(
      [local.authUrl, local.platformUrl, selected.dashboardUrl].map(
        assertPortFree,
      ),
    );
    databaseUp();
    await assertDatabaseAvailable(database);
    runDirectory = createRun(profile);
    const dbReader = spawnDatabaseLogFollower();
    readers.push(dbReader);
    const dbOutput = new ServiceOutput("db", runDirectory, () =>
      visible.has("db"),
    );
    outputs.push(dbOutput);
    dbOutput.attach(dbReader.stdout, false);
    dbOutput.attach(dbReader.stderr, true);
    dbReader.once("error", (error) =>
      console.error(`DB log reader failed: ${error.message}`),
    );
    dbReader.once("exit", (code) => {
      if (!stopping && code)
        console.error(
          `DB log reader exited ${code}; applications remain running`,
        );
    });
    const backendEnv = {
      ...base,
      CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE: database,
    };
    start("auth", "corepack", ["pnpm", "dev:auth"], backendEnv);
    await ready(
      new URL("/api/auth/get-session", local.authUrl).toString(),
      [200, 401],
    );
    start("api", "corepack", ["pnpm", "dev:api"], backendEnv);
    await ready(
      new URL("/v1/control-panel/identity", local.platformUrl).toString(),
      [401],
    );
    start("dashboard", "corepack", ["pnpm", "dev:dashboard"], {
      ...base,
      VIBEEASY_DASHBOARD_CONFIG: "local",
    });
  } else {
    await assertPortFree(selected.dashboardUrl);
    runDirectory = createRun(profile);
    start(
      "dashboard",
      "corepack",
      ["pnpm", "--filter", "@vibeeasy/control-panel", "dev:cloud"],
      {
        ...base,
        CLOUDFLARE_API_TOKEN: process.env.CLOUDFLARE_API_TOKEN,
        CLOUDFLARE_ACCOUNT_ID: process.env.CLOUDFLARE_ACCOUNT_ID,
        VIBEEASY_DASHBOARD_CONFIG: "cloud",
      },
    );
  }
  await ready(
    new URL("/api/identity", selected.dashboardUrl).toString(),
    [401],
  );
  const readyText = `Dashboard ready: ${selected.dashboardUrl}`;
  console.log(
    `\n${process.stdout.isTTY && !process.env.NO_COLOR ? `\x1b[1;32m${readyText}\x1b[0m` : readyText}`,
  );
  console.log(`Mode: ${profile}; logs: ${runDirectory}`);
  if (process.stdin.isTTY && process.stdout.isTTY) {
    const ids = (Object.keys(SERVICES) as ServiceId[]).filter((id) =>
      SERVICES[id].profiles.includes(profile as never),
    );
    console.log(
      `Keys: ${ids.map((id, i) => `${i + 1} ${id}`).join(", ")}; a show all; m mute all; c clear; h help; q quit`,
    );
    process.stdin.setRawMode(true);
    process.stdin.resume();
    restoreTerminal = () => {
      if (process.stdin.isTTY) process.stdin.setRawMode(false);
      process.stdin.pause();
    };
    process.once("exit", restoreTerminal);
    process.stdin.on("data", (chunk: Buffer) => {
      const key = chunk.toString();
      const index = Number(key) - 1;
      if (key === "q" || key === "\u0003") void shutdown(0);
      else if (key === "a") visible = new Set(ids);
      else if (key === "m") visible.clear();
      else if (key === "c") process.stdout.write("\x1b[2J\x1b[H");
      else if (key === "h")
        console.log(
          `1-${ids.length} toggle source; a show all; m mute all; c clear; h help; q quit`,
        );
      else if (index >= 0 && index < ids.length) {
        const id = ids[index];
        if (id) visible.has(id) ? visible.delete(id) : visible.add(id);
      }
    });
  }
  console.log(
    `Backend: ${profile === "cloud" ? "deployed development api-dev" : "local Platform and Auth"}`,
  );
  console.log(
    `Data: ${profile === "cloud" ? "shared development services" : "local PostgreSQL and Worker state"}`,
  );
  if (profile === "cloud")
    console.log(
      "Cloud writes affect shared development data and can incur provider costs.",
    );
} catch (error) {
  console.error(
    error instanceof Error ? error.message : "Dashboard startup failed",
  );
  await shutdown(1);
}

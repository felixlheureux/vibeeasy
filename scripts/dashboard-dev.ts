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
import { createDatabaseClient } from "@vibeeasy/db";

// Tooling-only bounds. A failed process or unreachable endpoint stops startup.
const STARTUP_DEADLINE_MS = 60_000;
const READY_POLL_MS = 250;
const SHUTDOWN_GRACE_MS = 5_000;
const root = resolve(import.meta.dirname, "..");
const requested = process.argv[2];
const profile = assertDashboardDevelopmentSelection(requested, process.env);
const selected = dashboardDevelopmentProfile(profile);
const local = getEnvironmentConfig("local");
const children: ChildProcess[] = [];
let stopping = false;

function localDatabaseUrl(value: string | undefined): string {
  if (!value)
    throw new Error(
      "Set DATABASE_URL for the local PostgreSQL database and run pnpm db:migrate explicitly",
    );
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
  const client = createDatabaseClient({
    connectionString: url,
    connectionTimeoutMillis: 3_000,
    query_timeout: 3_000,
  });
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
    await client.end().catch(() => {});
  }
}

function start(
  label: string,
  command: string,
  args: string[],
  env: NodeJS.ProcessEnv,
): ChildProcess {
  const child = spawn(command, args, {
    cwd: root,
    env,
    stdio: "inherit",
    detached: true,
  });
  children.push(child);
  child.once("error", (error) => {
    if (!stopping) {
      console.error(`${label} could not start: ${error.message}`);
      void shutdown(1);
    }
  });
  child.once("exit", (code, signal) => {
    if (!stopping) {
      console.error(
        `${label} exited before or during dashboard development (${code ?? signal ?? "unknown"})`,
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
  for (const child of children) {
    if (child.pid && child.exitCode === null) {
      try {
        process.kill(-child.pid, "SIGTERM");
      } catch {
        /* already exited */
      }
    }
  }
  await Promise.race([
    Promise.all(
      children.map((child) =>
        child.exitCode !== null
          ? Promise.resolve()
          : new Promise<void>((resolve) => child.once("exit", () => resolve())),
      ),
    ),
    new Promise((resolve) => setTimeout(resolve, SHUTDOWN_GRACE_MS)),
  ]);
  for (const child of children) {
    if (child.pid && child.exitCode === null) {
      try {
        process.kill(-child.pid, "SIGKILL");
      } catch {
        /* already exited */
      }
    }
  }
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
    const database = localDatabaseUrl(process.env.DATABASE_URL);
    for (const app of ["auth", "platform"]) {
      if (!existsSync(resolve(root, "apps", app, ".dev.vars")))
        throw new Error(
          `Missing apps/${app}/.dev.vars for local Worker startup`,
        );
    }
    await assertDatabaseAvailable(database);
    await Promise.all(
      [local.authUrl, local.platformUrl, selected.dashboardUrl].map(
        assertPortFree,
      ),
    );
    const backendEnv = {
      ...base,
      CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE: database,
    };
    start("Auth", "corepack", ["pnpm", "dev:auth"], backendEnv);
    await ready(
      new URL("/api/auth/get-session", local.authUrl).toString(),
      [200, 401],
    );
    start("Platform", "corepack", ["pnpm", "dev:api"], backendEnv);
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
  console.log(`Dashboard ready: ${selected.dashboardUrl}`);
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

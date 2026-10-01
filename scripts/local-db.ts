import { spawn, spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { StringDecoder } from "node:string_decoder";
import {
  cleanTerminal,
  displayLabel,
  LOG_POLICY,
  parseTailOptions,
  ROOT,
} from "./local-dev-services.ts";

const composeFile = resolve(ROOT, "docker/docker-compose.yml");
const service = "postgres";
const project = "docker"; // Existing Compose project identity comes from docker/.
const denied = [
  "DOCKER_HOST",
  "DOCKER_CONTEXT",
  "DOCKER_CONFIG",
  "COMPOSE_FILE",
  "COMPOSE_PROJECT_NAME",
  "COMPOSE_PROFILES",
  "COMPOSE_ENV_FILES",
];

function dockerEnv(): NodeJS.ProcessEnv {
  for (const key of denied)
    if (process.env[key])
      throw new Error(`Unset ${key} before using the local database command`);
  return { ...process.env, COMPOSE_ANSI: "never", COMPOSE_MENU: "false" };
}

function assertLocalDocker(env: NodeJS.ProcessEnv): void {
  const context = spawnSync(
    "docker",
    ["context", "inspect", "--format", "{{json .Endpoints.docker.Host}}"],
    { cwd: ROOT, env, encoding: "utf8", timeout: 5_000 },
  );
  if (context.error || context.status !== 0)
    throw new Error(
      "Docker is unavailable; start Docker Desktop or Colima and select a local context",
    );
  let host: string;
  try {
    host = JSON.parse(context.stdout.trim()) as string;
  } catch {
    throw new Error("Cannot verify Docker context endpoint");
  }
  if (
    !/^unix:\/\/(?:\/var\/run\/docker\.sock|\/Users\/[^/]+\/(?:\.docker\/run\/docker\.sock|\.colima\/[^/]+\/docker\.sock)|\/home\/[^/]+\/\.docker\/run\/docker\.sock|\/run\/user\/\d+\/docker\.sock)$/.test(
      host,
    )
  )
    throw new Error(
      `Docker context is not an approved local Unix socket; select local Docker Desktop or Colima`,
    );
}

function args(...command: string[]): string[] {
  return ["compose", "-f", composeFile, "-p", project, ...command];
}

function run(command: string[], timeout: number): string {
  const env = dockerEnv();
  assertLocalDocker(env);
  const result = spawnSync("docker", args(...command), {
    cwd: ROOT,
    env,
    encoding: "utf8",
    timeout,
    maxBuffer: 1024 * 1024,
  });
  if (result.error || result.status !== 0)
    throw new Error(
      cleanTerminal(
        result.stderr ||
          result.stdout ||
          result.error?.message ||
          "Docker Compose failed",
      ).trim(),
    );
  return cleanTerminal(result.stdout).trim();
}

export function databaseUp(): void {
  run(
    [
      "up",
      "--detach",
      "--no-deps",
      "--no-recreate",
      "--wait",
      "--wait-timeout",
      "60",
      service,
    ],
    70_000,
  );
  const status = databaseStatus();
  if (status.state !== "running" || status.health !== "healthy")
    throw new Error(
      `Local PostgreSQL did not become healthy: ${status.state} (${status.health})`,
    );
}

export function databaseStatus(): { state: string; health: string } {
  const output = run(["ps", "--all", "--format", "json", service], 10_000);
  if (!output) return { state: "absent", health: "none" };
  let rows: unknown[];
  try {
    rows = output.split("\n").map((line) => JSON.parse(line));
  } catch {
    throw new Error("Cannot inspect local PostgreSQL Compose status");
  }
  if (rows.length !== 1)
    throw new Error("Unexpected local PostgreSQL container count");
  const row = rows[0] as Record<string, unknown>;
  if (
    row.Name !== "vibeeasy-postgres" ||
    row.Service !== service ||
    row.Project !== project
  )
    throw new Error(
      "Compose container identity does not match local PostgreSQL",
    );
  return {
    state: String(row.State ?? "unknown"),
    health: String(row.Health ?? "unknown"),
  };
}

export function databaseStop(): void {
  if (databaseStatus().state === "absent")
    throw new Error("Local PostgreSQL container is absent");
  run(["stop", service], 30_000);
}

export async function databaseLogs(argsInput: string[]): Promise<void> {
  const { tail, follow, plain } = parseTailOptions(argsInput);
  const status = databaseStatus();
  if (status.state === "absent")
    throw new Error("Local PostgreSQL container is absent; run pnpm db:up");
  if (status.state !== "running")
    console.error(
      `Local PostgreSQL is ${status.state}; showing retained container logs`,
    );
  const child = spawn(
    "docker",
    args(
      "logs",
      "--no-color",
      "--no-log-prefix",
      "--timestamps",
      "--tail",
      String(tail),
      ...(follow ? ["--follow"] : []),
      service,
    ),
    { cwd: ROOT, env: dockerEnv(), stdio: ["ignore", "pipe", "pipe"] },
  );
  for (const [stream, destination] of [
    [child.stdout, process.stdout],
    [child.stderr, process.stderr],
  ] as const) {
    const decoder = new StringDecoder("utf8");
    let pending = "";
    const emit = (line: string) =>
      destination.write(
        `${displayLabel("db", destination, plain)} ${cleanTerminal(line)}\n`,
      );
    stream?.on("data", (chunk: Buffer) => {
      pending += decoder.write(chunk);
      let index = pending.indexOf("\n");
      while (index !== -1) {
        emit(pending.slice(0, index));
        pending = pending.slice(index + 1);
        index = pending.indexOf("\n");
      }
      if (Buffer.byteLength(pending) > LOG_POLICY.maxLineBytes) {
        emit(`${pending.slice(0, LOG_POLICY.maxLineBytes)} [line truncated]`);
        pending = "";
      }
    });
    stream?.once("end", () => {
      pending += decoder.end();
      if (pending) emit(pending);
    });
  }
  const stop = () => child.kill("SIGTERM");
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    const code = await new Promise<number>((done, fail) => {
      child.once("error", fail);
      child.once("close", (code) => done(code ?? 1));
    });
    if (code && !child.killed)
      throw new Error(`Docker Compose logs exited ${code}`);
  } finally {
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
  }
}

export function spawnDatabaseLogFollower() {
  const env = dockerEnv();
  assertLocalDocker(env);
  return spawn(
    "docker",
    args(
      "logs",
      "--no-color",
      "--no-log-prefix",
      "--timestamps",
      "--tail",
      "0",
      "--follow",
      service,
    ),
    {
      cwd: ROOT,
      env,
      stdio: ["ignore", "pipe", "pipe"],
      detached: true,
    },
  );
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === resolve(import.meta.filename)
) {
  const [command, ...rest] = process.argv.slice(2);
  try {
    if (command === "--help" || command === "help")
      console.log(
        "db:up | db:status | db:stop | db:logs [--tail 1..500] [--no-follow] [--plain]",
      );
    else if (command === "logs") await databaseLogs(rest);
    else {
      if (rest.length) throw new Error(`Unknown option ${rest[0]}`);
      if (command === "up") databaseUp();
      else if (command === "status") {
        const status = databaseStatus();
        console.log(`vibeeasy-postgres: ${status.state} (${status.health})`);
      } else if (command === "stop") databaseStop();
      else throw new Error("Choose up, logs, status, or stop");
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}

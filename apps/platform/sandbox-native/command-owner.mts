// Image-owned foreground command controller. All control files live in a
// root-only directory, outside customer source and the backup tree.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { GUEST_GID, GUEST_UID } from "./guest-identity.mts";
import type {
  CommandControlInput,
  CommandInput,
  GuestInput,
  StreamKind,
} from "./native-types.mts";
import {
  errorCode,
  errorMessage,
  integer,
  record,
  string,
} from "./native-types.mts";

interface Intent {
  token: string;
  generation: string;
  projectId: string;
  ownerToken: string;
  effectId: string;
  startedAt: number;
}
interface CommandRecord {
  namespaceInode: number;
  phase: string;
}
interface Terminal {
  reason: "not_started" | "exited" | "timed_out" | "cancelled" | "unknown";
  startedAt: number;
  finishedAt: number;
  exitCode: number | null;
  signal: string | null;
  truncated: boolean;
  cause?: string;
  streamError?: boolean;
  pipesClosed?: boolean;
}
interface Observation {
  activity: "unknown" | "active" | "settled";
  phase: string;
  terminal: Terminal | null;
  receiptError?: string;
}
type Slice = {
  bytes: string;
  cursor: number;
  missing?: boolean;
  failure?: string;
};
type LaunchRecord =
  | { kind: "launched" }
  | { kind: "not_started"; cause: string };

function readIntent(value: unknown): Intent {
  const entry = record(value, "command_record_invalid");
  return {
    token: string(entry.token, "command_record_invalid"),
    generation: string(entry.generation, "command_record_invalid"),
    projectId: string(entry.projectId, "command_record_invalid"),
    ownerToken: string(entry.ownerToken, "command_record_invalid"),
    effectId: string(entry.effectId, "command_record_invalid"),
    startedAt: integer(entry.startedAt, "command_record_invalid"),
  };
}
function readCommandRecord(value: unknown): CommandRecord {
  const entry = record(value, "command_record_invalid");
  return {
    namespaceInode: integer(entry.namespaceInode, "command_record_invalid"),
    phase: string(entry.phase, "command_record_invalid"),
  };
}
function readTerminal(value: unknown): Terminal {
  const entry = record(value, "command_terminal_invalid");
  if (
    !["not_started", "exited", "timed_out", "cancelled", "unknown"].includes(
      String(entry.reason),
    ) ||
    typeof entry.truncated !== "boolean" ||
    !(entry.exitCode === null || Number.isSafeInteger(entry.exitCode)) ||
    !(entry.signal === null || typeof entry.signal === "string") ||
    (entry.reason === "not_started" && typeof entry.cause !== "string") ||
    (entry.streamError !== undefined &&
      typeof entry.streamError !== "boolean") ||
    (entry.pipesClosed !== undefined && typeof entry.pipesClosed !== "boolean")
  )
    throw Error("command_terminal_invalid");
  return {
    reason: entry.reason as Terminal["reason"],
    startedAt: integer(entry.startedAt, "command_terminal_invalid"),
    finishedAt: integer(entry.finishedAt, "command_terminal_invalid"),
    exitCode: entry.exitCode as number | null,
    signal: entry.signal as string | null,
    truncated: entry.truncated,
    ...(typeof entry.cause === "string" ? { cause: entry.cause } : {}),
    ...(typeof entry.streamError === "boolean"
      ? { streamError: entry.streamError }
      : {}),
    ...(typeof entry.pipesClosed === "boolean"
      ? { pipesClosed: entry.pipesClosed }
      : {}),
  };
}

const ROOT = "/run/vibeeasy-commands";
const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 10));
const validId = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value);

function readFile(file: string, limit = 16384) {
  let fd: number | undefined;
  try {
    fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    const stat = fs.fstatSync(fd);
    if (!stat.isFile() || stat.size > limit)
      throw Error("command_record_invalid");
    const data = Buffer.alloc(stat.size);
    fs.readSync(fd, data, 0, data.length, 0);
    return data;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}
function publish(dir: string, name: string, value: object) {
  const temp = path.join(dir, `${name}-${process.pid}.tmp`);
  fs.writeFileSync(temp, JSON.stringify(value), { mode: 0o600, flag: "wx" });
  fs.renameSync(temp, path.join(dir, `${name}.json`));
}
function publishTerminal(
  dir: string,
  value: Partial<Terminal> & Pick<Terminal, "reason" | "truncated">,
) {
  const temp = path.join(dir, `terminal-${process.pid}.tmp`);
  const intent = read(dir, "intent");
  fs.writeFileSync(
    temp,
    JSON.stringify({
      startedAt: intent?.startedAt ?? Date.now(),
      finishedAt: Date.now(),
      exitCode: null,
      signal: null,
      ...value,
    }),
    { mode: 0o600, flag: "wx" },
  );
  try {
    fs.linkSync(temp, path.join(dir, "terminal.json"));
  } catch (error) {
    if (errorCode(error) !== "EEXIST") throw error;
  } finally {
    fs.unlinkSync(temp);
  }
}
function read(dir: string, name: "intent"): Intent | null;
function read(dir: string, name: "record"): CommandRecord | null;
function read(dir: string, name: "terminal"): Terminal | null;
function read(
  dir: string,
  name: "intent" | "record" | "terminal",
): Intent | CommandRecord | Terminal | null {
  try {
    const value: unknown = JSON.parse(
      readFile(path.join(dir, `${name}.json`)).toString(),
    );
    return name === "intent"
      ? readIntent(value)
      : name === "record"
        ? readCommandRecord(value)
        : readTerminal(value);
  } catch (error) {
    if (errorCode(error) === "ENOENT") return null;
    throw error;
  }
}
function outputFile(dir: string, name: string, limit: number) {
  try {
    return readFile(path.join(dir, name), limit).toString("base64");
  } catch (error) {
    if (errorCode(error) === "ENOENT") return "";
    throw error;
  }
}
function outputSlice(
  dir: string,
  name: string,
  offset: number,
  limit: number,
): Slice {
  const file = path.join(dir, name);
  let fd: number | undefined;
  try {
    fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    const info = fs.fstatSync(fd);
    if (!info.isFile() || info.size > limit || offset > info.size)
      throw Error("command_output_invalid");
    const bytes = Buffer.alloc(Math.min(32768, info.size - offset));
    const length = fs.readSync(fd, bytes, 0, bytes.length, offset);
    return {
      bytes: bytes.subarray(0, length).toString("base64"),
      cursor: offset + length,
    };
  } catch (error) {
    if (errorCode(error) === "ENOENT" && offset === 0)
      return { bytes: "", cursor: 0, missing: true };
    throw error;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}
function observeTerminal(dir: string): {
  terminal: Terminal | null;
  receiptError?: string;
} {
  try {
    const value = read(dir, "terminal");
    if (value === null) return { terminal: null };
    return { terminal: value };
  } catch (error) {
    if (
      !(error instanceof SyntaxError) &&
      !["command_record_invalid", "command_terminal_invalid"].includes(
        errorMessage(error),
      )
    )
      throw error;
    // Never consume malformed receipt bytes as outcome evidence. The protected
    // kernel view remains independently observable, including after init died.
    return {
      terminal: null,
      receiptError:
        errorCode(error) ?? (error instanceof Error ? error.name : "Error"),
    };
  }
}
function command(argv: [string, ...string[]], deadlineMs?: number) {
  const result = spawnSync(argv[0], argv.slice(1), {
    env: { PATH: "/usr/sbin:/usr/bin:/sbin:/bin" },
    maxBuffer: 4096,
    timeout: deadlineMs ? Math.max(1, deadlineMs - Date.now()) : 3000,
    encoding: "utf8",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(`command_control_failed:${argv[0]}`);
}
function decide(dir: string, decision: string) {
  const temp = path.join(dir, `decision-${process.pid}`);
  fs.writeFileSync(temp, decision, { mode: 0o600, flag: "wx" });
  try {
    fs.linkSync(temp, path.join(dir, "decision"));
  } catch (error) {
    if (errorCode(error) !== "EEXIST") throw error;
  } finally {
    fs.unlinkSync(temp);
  }
  return readFile(path.join(dir, "decision"), 32).toString();
}
function ownerDir(config: CommandControlInput) {
  if (
    !validId(config.token) ||
    !validId(config.generation) ||
    !validId(config.projectId) ||
    !validId(config.ownerToken) ||
    !validId(config.effectId)
  )
    throw Error("command_identity_invalid");
  return `${ROOT}/${config.token}`;
}
function executableAbsent(config: CommandInput) {
  const executable = config.argv[0];
  const candidates = executable.includes("/")
    ? [path.resolve(config.cwd, executable)]
    : (config.env.PATH ?? "")
        .split(":")
        .map((part) => path.resolve(part || config.cwd, executable));
  // Only a complete negative lookup establishes that nothing could launch.
  if (candidates.length > 64) return false;
  return candidates.every((candidate) => !fs.existsSync(candidate));
}
function guestEnvironment(env: Record<string, string>) {
  return {
    ...env,
    HOME: "/home/vibeeasy",
    XDG_CACHE_HOME: "/home/vibeeasy/.cache",
    npm_config_cache: "/home/vibeeasy/.npm",
    COREPACK_HOME: "/home/vibeeasy/.cache/node/corepack",
  };
}
export function guestArgv() {
  return [
    `--reuid=${GUEST_UID}`,
    `--regid=${GUEST_GID}`,
    "--clear-groups",
    "--bounding-set=-all",
    "--inh-caps=-all",
    "--ambient-caps=-all",
    "--no-new-privs",
    "--",
    process.execPath,
    "/opt/vibeeasy-runtime/guest-launcher.mts",
  ];
}
export function guestInput(config: GuestInput) {
  return JSON.stringify({ ...config, env: guestEnvironment(config.env) });
}
export function launchGuest(config: GuestInput) {
  const child = spawn("setpriv", guestArgv(), {
    cwd: "/workspace",
    env: { PATH: "/usr/sbin:/usr/bin:/sbin:/bin" },
    detached: true,
    stdio: ["pipe", "pipe", "pipe", "pipe"],
  });
  const launched = new Promise<LaunchRecord>((resolve, reject) => {
    let bytes = Buffer.alloc(0);
    child.once("error", reject);
    child.stdin.once("error", reject);
    child.stdio[3]?.on("error", reject);
    child.stdio[3]?.on("data", (chunk: Buffer) => {
      if (bytes.length + chunk.length > 4096) {
        reject(Error("guest_launch_record_too_large"));
        return;
      }
      bytes = Buffer.concat([bytes, chunk]);
    });
    child.stdio[3]?.once("end", () => {
      try {
        const value = record(
          JSON.parse(bytes.toString("utf8")) as unknown,
          "guest_launch_record_invalid",
        );
        if (value.kind === "launched") resolve({ kind: "launched" });
        else if (
          value.kind === "not_started" &&
          typeof value.cause === "string"
        )
          resolve({ kind: "not_started", cause: value.cause });
        else throw Error("guest_launch_record_invalid");
      } catch (error) {
        reject(error);
      }
    });
  });
  void launched.catch(() => {});
  child.stdin.end(guestInput(config));
  return { child, launched };
}
export function prepareGuest(deadlineMs: number) {
  // Source is materialized by root-owned native file/backup helpers. GNU chown
  // operates on the exact image-owned roots and does not follow symlinks.
  for (const directory of [
    "/workspace/project",
    "/workspace/.vibeeasy",
    "/workspace/.vibeeasy-template-staging",
  ]) {
    if (fs.existsSync(directory))
      command(
        [
          "chown",
          "-R",
          "--no-dereference",
          "--from=0",
          `${GUEST_UID}:${GUEST_GID}`,
          "--",
          directory,
        ],
        deadlineMs,
      );
  }
}
function inspect(dir: string, identity: CommandControlInput): Observation {
  const intent = read(dir, "intent");
  if (
    intent?.token !== identity.token ||
    intent?.generation !== identity.generation ||
    intent?.projectId !== identity.projectId ||
    intent?.ownerToken !== identity.ownerToken ||
    intent?.effectId !== identity.effectId
  )
    throw Error("command_identity_changed");
  const record = read(dir, "record");
  const terminal = observeTerminal(dir);
  if (!record)
    return {
      activity: "unknown",
      phase: "launching",
      ...terminal,
    };
  if (
    fs.statSync(path.join(dir, "pid")).ino !== record.namespaceInode ||
    fs.statfsSync(path.join(dir, "proc")).type !== 0x9fa0
  )
    throw Error("command_namespace_changed");
  const entries = fs.opendirSync(path.join(dir, "proc"));
  let empty = true;
  try {
    for (
      let entry = entries.readSync();
      entry !== null;
      entry = entries.readSync()
    ) {
      if (/^\d+$/.test(entry.name)) {
        empty = false;
        break;
      }
    }
  } finally {
    entries.closeSync();
  }
  let dead = false;
  if (empty) {
    const probe = spawnSync("nsenter", [`--pid=${dir}/pid`, "/bin/true"], {
      env: { PATH: "/usr/sbin:/usr/bin:/sbin:/bin" },
      timeout: 3000,
      maxBuffer: 4096,
      encoding: "utf8",
    });
    if (probe.error) throw probe.error;
    dead = probe.status === 1 && /Cannot allocate memory/.test(probe.stderr);
  }
  return {
    activity: empty && dead ? "settled" : "active",
    phase: record.phase,
    ...terminal,
  };
}
function result(
  dir: string,
  config: CommandControlInput,
  observed: Observation,
) {
  const terminal = observed.terminal;
  if (!terminal)
    return {
      kind: "result",
      execution_id: config.token,
      exit_code: -1,
      stdout: outputFile(dir, "stdout", config.maxOutputBytes),
      stderr: outputFile(dir, "stderr", config.maxOutputBytes),
      timed_out: false,
      truncated: false,
      command_status: "unknown",
      phase: observed.receiptError ? "receipt_invalid" : observed.phase,
      local_activity: observed.activity,
      execution_outcome: "unknown",
    };
  if (terminal.reason === "not_started")
    return {
      kind: "not_started",
      execution_id: config.token,
      reason: terminal.cause,
    };
  return {
    kind: "result",
    execution_id: config.token,
    exit_code: terminal.exitCode ?? -1,
    signal: terminal.signal ?? null,
    stdout: outputFile(dir, "stdout", config.maxOutputBytes),
    stderr: outputFile(dir, "stderr", config.maxOutputBytes),
    timed_out: terminal.reason === "timed_out",
    truncated: terminal.truncated,
    command_status: terminal.reason,
    phase: observed.phase,
    local_activity: observed.activity,
    execution_outcome:
      observed.activity === "settled" &&
      terminal.reason === "exited" &&
      !terminal.streamError &&
      terminal.pipesClosed
        ? "completed"
        : "unknown",
  };
}
function inspection(
  dir: string,
  config: CommandControlInput,
  observed: Observation,
) {
  const slice = (name: string, cursor: number): Slice => {
    try {
      return outputSlice(dir, name, cursor, config.maxOutputBytes);
    } catch (error) {
      return { bytes: "", cursor, failure: errorCode(error) ?? "invalid" };
    }
  };
  const stdout = slice("stdout", config.stdoutCursor ?? 0);
  const stderr = slice("stderr", config.stderrCursor ?? 0);
  const missingOutput =
    observed.terminal?.reason !== "not_started" &&
    !!(stdout.missing || stderr.missing) &&
    (observed.terminal || ["running", "settling"].includes(observed.phase));
  const outputFailure = !!(
    observed.terminal?.streamError ||
    stdout.failure ||
    stderr.failure ||
    missingOutput
  );
  return {
    executionId: config.token,
    status: observed.terminal
      ? "terminal"
      : observed.activity === "settled"
        ? "unavailable"
        : "running",
    commandStatus:
      observed.terminal?.reason ??
      (observed.activity === "settled" ? "unknown" : "running"),
    activity: observed.activity,
    executionOutcome:
      observed.activity === "settled" &&
      observed.terminal?.reason === "exited" &&
      !outputFailure &&
      observed.terminal.pipesClosed
        ? "completed"
        : "unknown",
    phase: observed.phase,
    receiptError: observed.receiptError ?? null,
    exitCode: observed.terminal?.exitCode ?? null,
    signal: observed.terminal?.signal ?? null,
    outputFailure,
    ...(stdout.failure || stderr.failure || missingOutput
      ? {
          outputFailureReason:
            stdout.failure ?? stderr.failure ?? "spool_missing",
        }
      : {}),
    truncated:
      observed.terminal?.truncated ??
      fs.existsSync(path.join(dir, "truncated")),
    stdout: stdout.bytes,
    stderr: stderr.bytes,
    stdoutCursor: stdout.cursor,
    stderrCursor: stderr.cursor,
  };
}
export async function inspectCommand(config: CommandControlInput) {
  const dir = ownerDir(config);
  const observed = inspect(dir, config);
  return inspection(dir, config, observed);
}
export async function waitCommand(config: CommandControlInput) {
  const dir = ownerDir(config);
  const waitUntilMs = config.waitUntilMs ?? config.deadlineMs;
  for (;;) {
    const observed = inspect(dir, config);
    if (
      observed.terminal ||
      observed.activity === "settled" ||
      Date.now() >= waitUntilMs
    )
      return inspection(dir, config, observed);
    await pause();
  }
}
export async function cancelCommand(config: CommandControlInput) {
  const dir = ownerDir(config);
  const waitUntilMs = config.waitUntilMs ?? config.deadlineMs;
  let observed = inspect(dir, config);
  if (observed.terminal || observed.activity === "settled")
    return inspection(dir, config, observed);
  // A root-only, immutable request is visible to PID 1 even if this RPC dies.
  const decision = decide(dir, "cancelled");
  if (decision === "admitted") {
    const temp = path.join(dir, `cancel-${process.pid}.tmp`);
    fs.writeFileSync(temp, "1", { mode: 0o600, flag: "wx" });
    try {
      fs.linkSync(temp, path.join(dir, "cancel"));
    } catch (error) {
      if (errorCode(error) !== "EEXIST") throw error;
    } finally {
      fs.unlinkSync(temp);
    }
    // The pinned namespace FD is the signal target; a recycled outer PID or
    // successor namespace cannot be reached through this path.
    const signal = spawnSync(
      "nsenter",
      [`--pid=${dir}/pid`, "/bin/kill", "-TERM", "1"],
      {
        env: { PATH: "/usr/sbin:/usr/bin:/sbin:/bin" },
        timeout: 3000,
        maxBuffer: 4096,
      },
    );
    if (signal.error) throw signal.error;
    // A dead namespace can race cancellation. Reinspect its exact receipt.
    if (signal.status !== 0 && !inspect(dir, config).terminal)
      throw Error("command_cancel_signal_unknown");
  }
  while (Date.now() < waitUntilMs) {
    observed = inspect(dir, config);
    if (
      observed.activity === "settled" ||
      observed.terminal?.reason === "not_started"
    )
      break;
    await pause();
  }
  return inspection(dir, config, observed);
}
export async function foreground(config: CommandInput) {
  const dir = ownerDir(config);
  fs.mkdirSync(ROOT, { recursive: true, mode: 0o700 });
  let created = false;
  let launchPipe: import("node:stream").Readable | null | undefined;
  try {
    fs.mkdirSync(dir, { mode: 0o700 });
    created = true;
  } catch (error) {
    if (errorCode(error) !== "EEXIST") throw error;
  }
  if (created) {
    publish(dir, "intent", {
      token: config.token,
      generation: config.generation,
      projectId: config.projectId,
      ownerToken: config.ownerToken,
      effectId: config.effectId,
      operation: "runCommand",
      startedAt: Date.now(),
      deadlineMs: config.deadlineMs,
    });
    command(["mount", "--bind", dir, dir]);
    command(["mount", "--make-private", dir]);
    fs.writeFileSync(path.join(dir, "pid"), "", { mode: 0o600 });
    fs.mkdirSync(path.join(dir, "proc"), { mode: 0o700 });
    const child = spawn(
      "unshare",
      [
        `--pid=${dir}/pid`,
        "--fork",
        process.execPath,
        "/opt/vibeeasy-runtime/process-supervisor.mts",
        "command-init",
      ],
      {
        cwd: "/workspace",
        env: { PATH: "/usr/sbin:/usr/bin:/sbin:/bin" },
        stdio: ["pipe", "ignore", "pipe"],
        detached: true,
      },
    );
    launchPipe = child.stderr;
    child.stdin.end(JSON.stringify(config));
    let launchError = "";
    child.stderr.on("data", (chunk) => {
      if (Buffer.byteLength(launchError) < 4096)
        launchError += chunk.toString("utf8").slice(0, 4096);
    });
    child.once("error", (error) => {
      publishTerminal(dir, {
        reason: "not_started",
        cause: errorCode(error) ?? error.message,
        finishedAt: Date.now(),
        truncated: false,
      });
    });
    child.once("exit", (code) => {
      if (code !== 0 && !read(dir, "record") && !read(dir, "terminal"))
        publishTerminal(dir, {
          reason: "not_started",
          cause: launchError || "namespace_launch_rejected",
          finishedAt: Date.now(),
          truncated: false,
        });
    });
    // The pinned namespace and records survive a lost caller response.
    child.unref();
  }
  let observed: Observation;
  for (;;) {
    observed = inspect(dir, config);
    if (observed.activity === "settled") break;
    if (observed.terminal?.reason === "not_started") break;
    if (config.waitUntilMs !== undefined && Date.now() >= config.waitUntilMs) {
      // The detached namespace owns execution now. Its launch diagnostic pipe
      // must not keep this short-lived observer's Node event loop alive.
      launchPipe?.destroy();
      return inspection(dir, config, observed);
    }
    if (Date.now() >= config.deadlineMs) {
      if (decide(dir, "cancelled") === "cancelled") {
        publishTerminal(dir, {
          reason: "not_started",
          cause: "cancelled_before_admission",
          finishedAt: Date.now(),
          truncated: false,
        });
        observed = inspect(dir, config);
      }
      break;
    }
    await pause();
  }
  return config.waitUntilMs === undefined
    ? result(dir, config, observed)
    : inspection(dir, config, observed);
}

export async function commandInit(config: CommandInput) {
  const dir = ownerDir(config);
  if (process.pid !== 1) throw Error("command_init_not_pid_one");
  command(["mount", "-t", "proc", "proc", `${dir}/proc`]);
  const namespaceInode = fs.statSync("/proc/self/ns/pid").ino;
  const phase = (value: string) =>
    publish(dir, "record", { phase: value, namespaceInode });
  phase("ready");
  const finish = (
    terminal: Partial<Terminal> & Pick<Terminal, "reason" | "truncated">,
  ): never => {
    const startedAt = read(dir, "intent")?.startedAt;
    publishTerminal(dir, {
      ...terminal,
      ...(startedAt === undefined ? {} : { startedAt }),
      finishedAt: Date.now(),
    });
    process.exit(0);
  };
  if (
    decide(
      dir,
      Date.now() >= config.deadlineMs - config.cleanupMs
        ? "cancelled"
        : "admitted",
    ) !== "admitted"
  )
    finish({
      reason: "not_started",
      cause: "cancelled_before_admission",
      truncated: false,
    });
  phase("admitted");
  if (executableAbsent(config))
    finish({ reason: "not_started", cause: "ENOENT", truncated: false });
  prepareGuest(config.deadlineMs - config.cleanupMs);
  if (Date.now() >= config.deadlineMs - config.cleanupMs)
    finish({ reason: "timed_out", exitCode: null, truncated: false });
  phase("launching");
  let retained = 0,
    truncated = false,
    streamError = false;
  const key = config.env.BETTER_AUTH_SECRET
    ? Buffer.from(config.env.BETTER_AUTH_SECRET)
    : null;
  const pending = { stdout: Buffer.alloc(0), stderr: Buffer.alloc(0) };
  const output = {
    stdout: fs.openSync(path.join(dir, "stdout"), "wx", 0o600),
    stderr: fs.openSync(path.join(dir, "stderr"), "wx", 0o600),
  };
  const { child, launched } = launchGuest(config);
  const launchState: { value: LaunchRecord | null } = { value: null };
  void launched.then(
    (value) => {
      launchState.value = value;
    },
    () => {
      streamError = true;
      stop = true;
    },
  );
  let exitCode = null,
    signal = null,
    launchError = null,
    stop = false;
  const closed = new Promise<boolean>((resolve) =>
    child.once("close", () => resolve(true)),
  );
  child.once("error", (error) => {
    launchError = error;
  });
  child.once("exit", (code, sig) => {
    exitCode = code;
    signal = sig;
  });
  const append = (kind: StreamKind, data: Buffer, final = false) => {
    try {
      let bytes = data;
      if (key) {
        bytes = Buffer.concat([pending[kind], data]);
        const safe = [];
        let offset = 0;
        for (;;) {
          const match = bytes.indexOf(key, offset);
          if (match < 0) break;
          safe.push(bytes.subarray(offset, match), Buffer.from("[REDACTED]"));
          offset = match + key.length;
        }
        bytes = bytes.subarray(offset);
        let held = 0;
        if (!final) {
          for (let n = Math.min(bytes.length, key.length - 1); n > 0; n--)
            if (bytes.subarray(bytes.length - n).equals(key.subarray(0, n))) {
              held = n;
              break;
            }
        }
        pending[kind] = Buffer.from(bytes.subarray(bytes.length - held));
        safe.push(bytes.subarray(0, bytes.length - held));
        if (
          final &&
          bytes.length &&
          bytes.length < key.length &&
          bytes.equals(key.subarray(0, bytes.length))
        ) {
          safe.pop();
          safe.push(Buffer.from("[REDACTED]"));
        }
        bytes = Buffer.concat(safe);
      }
      const kept = bytes.subarray(
        0,
        Math.max(0, config.maxOutputBytes - retained),
      );
      if (kept.length) fs.writeSync(output[kind], kept);
      retained += kept.length;
      if (kept.length < bytes.length) truncated = true;
    } catch {
      streamError = true;
      stop = true;
    }
  };
  for (const kind of ["stdout", "stderr"] as const) {
    child[kind].on("data", (bytes: Buffer) => append(kind, bytes));
    child[kind].on("error", () => {
      streamError = true;
      stop = true;
    });
    child[kind].on("end", () => append(kind, Buffer.alloc(0), true));
  }
  await new Promise((resolve) => {
    child.once("spawn", resolve);
    child.once("error", resolve);
  });
  if (launchError)
    finish({
      reason: "not_started",
      cause: errorCode(launchError) ?? errorMessage(launchError),
      truncated,
    });
  phase("running");
  const stopAt = config.deadlineMs - config.cleanupMs;
  process.on("SIGTERM", () => {
    stop = true;
  });
  while (exitCode === null && signal === null && !stop && Date.now() < stopAt) {
    if (fs.existsSync(path.join(dir, "cancel"))) stop = true;
    await pause();
  }
  const timedOut =
    !stop && Date.now() >= stopAt && exitCode === null && signal === null;
  phase("settling");
  if (child.pid && (stop || timedOut || exitCode !== null || signal !== null)) {
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch (error) {
      if (errorCode(error) !== "ESRCH") throw error;
    }
  }
  const groupAlive = () => {
    const entries = fs.opendirSync(`${dir}/proc`);
    try {
      for (
        let entry = entries.readSync();
        entry !== null;
        entry = entries.readSync()
      ) {
        if (!/^\d+$/.test(entry.name)) continue;
        let stat: string;
        try {
          stat = fs.readFileSync(`${dir}/proc/${entry.name}/stat`, "utf8");
        } catch (error) {
          if (errorCode(error) === "ENOENT" || errorCode(error) === "ESRCH")
            continue;
          throw error;
        }
        const fields = stat
          .slice(stat.lastIndexOf(")") + 1)
          .trim()
          .split(/\s+/);
        if (Number(fields[2]) === child.pid && fields[0] !== "Z") return true;
      }
      return false;
    } finally {
      entries.closeSync();
    }
  };
  const grace = Date.now() + Math.floor(config.cleanupMs / 2);
  while (groupAlive() && Date.now() < grace) await pause();
  if (child.pid && groupAlive()) {
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch (error) {
      if (errorCode(error) !== "ESRCH") throw error;
    }
  }
  const pipesClosed = await Promise.race([
    closed,
    new Promise<boolean>((resolve) =>
      setTimeout(
        () => resolve(false),
        Math.max(
          0,
          Math.min(
            config.cleanupMs / 2,
            config.deadlineMs - Date.now() - config.cleanupMs / 2,
          ),
        ),
      ),
    ),
  ]);
  child.stdout.destroy();
  child.stderr.destroy();
  fs.closeSync(output.stdout);
  fs.closeSync(output.stderr);
  if (launchState.value?.kind === "not_started")
    finish({
      reason: "not_started",
      cause: launchState.value.cause,
      truncated,
      streamError,
      pipesClosed,
    });
  finish({
    reason: timedOut
      ? "timed_out"
      : stop
        ? "cancelled"
        : launchState.value?.kind === "launched" &&
            (exitCode !== null || signal !== null)
          ? "exited"
          : "unknown",
    exitCode,
    signal,
    truncated,
    streamError,
    pipesClosed,
  });
}

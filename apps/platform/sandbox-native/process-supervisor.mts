// Image-owned process supervision. Runtime records and customer output are untrusted.

import { spawn } from "node:child_process";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import {
  cancelCommand,
  commandInit,
  foreground,
  inspectCommand,
  launchGuest,
  prepareGuest,
  waitCommand,
} from "./command-owner.mts";
import type {
  NativeInput,
  RoleInput,
  StreamKind,
  SupervisorIdentity,
} from "./native-types.mts";
import {
  errorCode,
  errorMessage,
  errorName,
  integer,
  nativeInput,
  record,
  string,
} from "./native-types.mts";
import { supervisorAlive as observeSupervisor } from "./process-identity.mts";

const [entryMode, encoded] = process.argv.slice(2);
async function parseInput(): Promise<NativeInput> {
  try {
    let raw: unknown =
      entryMode === "foreground" || entryMode === "command-init"
        ? null
        : JSON.parse(encoded ?? "");
    if (raw === null) {
      const chunks: Buffer[] = [];
      let length = 0;
      for await (const chunk of process.stdin) {
        length += chunk.length;
        if (length > 1_048_576) throw Error("command_input_too_large");
        chunks.push(chunk);
      }
      raw = JSON.parse(Buffer.concat(chunks, length).toString("utf8"));
    }
    return nativeInput(entryMode, raw);
  } catch (error) {
    // JSON parse messages can include untrusted input, including credentials.
    const safeCategory =
      error instanceof Error &&
      ["invalid_role", "invalid_mode", "command_input_too_large"].includes(
        error.message,
      )
        ? `Error: ${error.message}`
        : `native_input_invalid (${error instanceof SyntaxError ? "SYNTAX" : "VALIDATION"})`;
    process.stderr.write(safeCategory);
    process.exit(70);
  }
}
const input = await parseInput();
const mode = input.mode;
const roleInput = "role" in input ? input : undefined;
function currentRole() {
  if (!roleInput) throw Error("invalid_role");
  return roleInput;
}
// Only the managed child receives auth env. Finite launch helpers carry exactly
// one derived key through private pipes, never argv, env or durable records.
let authSecret: string | undefined;
if (input.mode === "foreground" || input.mode === "command-init")
  authSecret = input.env.BETTER_AUTH_SECRET;
async function readAuthSecret() {
  if (!input.authSecretFromStdin) return;
  if (
    !(
      input.mode === "start" ||
      input.mode === "locked-start" ||
      input.mode === "role-run"
    ) ||
    input.role !== "dev"
  )
    throw Error("invalid_auth_transfer");
  let value = "";
  for await (const bytes of process.stdin) {
    value += bytes.toString("utf8");
    if (value.length > 43) throw Error("invalid_auth_transfer");
  }
  if (!/^[A-Za-z0-9_-]{43}$/.test(value)) throw Error("invalid_auth_transfer");
  authSecret = value;
  input.env = { ...input.env, BETTER_AUTH_SECRET: value };
}
const ROOT = "/workspace/.vibeeasy-runtime";
function readTail(path: string, limit: number, onClip = () => {}) {
  let fd: number | undefined;
  try {
    fd = fs.openSync(
      path,
      fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK,
    );
    const info = fs.fstatSync(fd);
    if (!info.isFile()) throw Error("log_not_regular");
    if (info.size > limit) onClip();
    const size = Math.min(info.size, limit);
    const bytes = Buffer.alloc(size);
    const read = fs.readSync(fd, bytes, 0, size, Math.max(0, info.size - size));
    return bytes.subarray(0, read);
  } catch (error) {
    if (errorCode(error) === "ENOENT") return Buffer.alloc(0);
    throw error;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}
async function boundedWait(
  promise: Promise<boolean>,
  ms: number,
): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<boolean>((resolve) => {
        timer = setTimeout(() => resolve(false), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
const pause = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));
function stat(
  pid: number,
): { state: string; group: number; birth: string } | null {
  try {
    const contents = fs.readFileSync(`/proc/${pid}/stat`, "utf8");
    const fields = contents
      .slice(contents.lastIndexOf(")") + 1)
      .trim()
      .split(/\s+/);
    if (!fields[0] || !fields[19]) throw Error("process_stat_invalid");
    return { state: fields[0], group: Number(fields[2]), birth: fields[19] };
  } catch (error) {
    if (errorCode(error) === "ENOENT") return null;
    throw error;
  }
}
function members(group: number) {
  return fs
    .readdirSync("/proc")
    .filter((name) => /^\d+$/.test(name))
    .map(Number)
    .map((pid) => ({ pid, ...stat(pid) }))
    .filter((row) => row.group === group && row.state !== "Z");
}
function signal(group: number, name: NodeJS.Signals) {
  try {
    process.kill(-group, name);
  } catch (error) {
    if (errorCode(error) !== "ESRCH") throw error;
  }
}
const rolePath = () => {
  if (!roleInput) throw Error("invalid_role");
  if (
    !["dev", "semantic"].includes(currentRole().role) ||
    !/^[0-9a-f-]{36}$/.test(currentRole().generation)
  )
    throw Error("invalid_role");
  if (readRecord(`${ROOT}/generation`) !== currentRole().generation)
    throw Error("role_generation_changed");
  return `${ROOT}/${currentRole().generation}/${currentRole().role}`;
};
function readRecord(path: string) {
  const fd = fs.openSync(
    path,
    fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK,
  );
  try {
    const info = fs.fstatSync(fd);
    if (!info.isFile() || info.size > 16384) throw Error("record_invalid");
    const bytes = Buffer.alloc(info.size);
    fs.readSync(fd, bytes, 0, bytes.length, 0);
    return bytes.toString("utf8");
  } finally {
    fs.closeSync(fd);
  }
}
function supervisorAlive(record: SupervisorIdentity) {
  return observeSupervisor(
    record,
    stat,
    (pid) => fs.readFileSync(`/proc/${pid}/cmdline`, "utf8"),
    fileURLToPath(import.meta.url),
  );
}
function identity(record: SupervisorIdentity) {
  if (
    record.generation !== currentRole().generation ||
    record.role !== currentRole().role ||
    !/^[0-9a-f-]{36}$/.test(record.token) ||
    !Number.isSafeInteger(record.supervisorPid) ||
    record.supervisorPid <= 0 ||
    !/^\d+$/.test(record.supervisorBirth)
  )
    throw Error("role_identity_unknown");
}
interface RoleRecord extends SupervisorIdentity {
  pid: number;
  birth: string | null;
  phase?: string;
  argv: string[];
  cwd: string;
  runtimeIdentity?: string;
}
type RoleObservation =
  | (RoleRecord & { state: "running" | "exited" })
  | (SupervisorIdentity & { phase: string; state: "launching" | "failed" });
function parseRoleIdentity(value: unknown): RoleRecord {
  const item = record(value, "role_identity_unknown");
  if (
    !Array.isArray(item.argv) ||
    !item.argv.every((arg: unknown) => typeof arg === "string")
  )
    throw Error("role_identity_unknown");
  return {
    token: string(item.token, "role_identity_unknown"),
    generation: string(item.generation, "role_identity_unknown"),
    role: string(item.role, "role_identity_unknown"),
    supervisorPid: integer(item.supervisorPid, "role_identity_unknown"),
    supervisorBirth: string(item.supervisorBirth, "role_identity_unknown"),
    pid: integer(item.pid, "role_identity_unknown"),
    birth:
      item.birth === null ? null : string(item.birth, "role_identity_unknown"),
    argv: item.argv as string[],
    cwd: string(item.cwd, "role_identity_unknown"),
    ...(typeof item.runtimeIdentity === "string"
      ? { runtimeIdentity: item.runtimeIdentity }
      : {}),
  };
}
function parseLaunchIdentity(
  value: unknown,
): SupervisorIdentity & { phase: "launching" | "failed" } {
  const item = record(value, "role_identity_unknown");
  if (item.phase !== "launching" && item.phase !== "failed")
    throw Error("role_identity_unknown");
  return {
    token: string(item.token, "role_identity_unknown"),
    generation: string(item.generation, "role_identity_unknown"),
    role: string(item.role, "role_identity_unknown"),
    supervisorPid: integer(item.supervisorPid, "role_identity_unknown"),
    supervisorBirth: string(item.supervisorBirth, "role_identity_unknown"),
    phase: item.phase,
  };
}
function inspect(dir: string): RoleObservation {
  let observed: RoleRecord;
  try {
    observed = parseRoleIdentity(
      JSON.parse(readRecord(`${dir}/record.json`)) as unknown,
    );
  } catch (error) {
    if (errorCode(error) !== "ENOENT") throw error;
    const launch = parseLaunchIdentity(
      JSON.parse(readRecord(`${dir}/launch.json`)) as unknown,
    );
    identity(launch);
    if (supervisorAlive(launch)) return { ...launch, state: "launching" };
    // Only an explicit spawn error proves no child was ever admitted.
    if (launch.phase === "failed") return { ...launch, state: "failed" };
    throw Error("role_launch_unknown");
  }
  if (
    observed.generation !== currentRole().generation ||
    observed.role !== currentRole().role ||
    !Number.isSafeInteger(observed.pid) ||
    observed.pid <= 0 ||
    (observed.birth !== null && !/^\d+$/.test(observed.birth)) ||
    !Number.isSafeInteger(observed.supervisorPid)
  )
    throw Error("role_identity_unknown");
  identity(observed);
  const child = stat(observed.pid);
  if (child && child.birth !== observed.birth)
    throw Error("role_child_birth_unknown");
  if (supervisorAlive(observed)) return { ...observed, state: "running" };
  if (members(observed.pid).length) throw Error("role_group_survived");
  return { ...observed, state: "exited" };
}
function emit(value: unknown) {
  process.stdout.write(JSON.stringify(value));
}
async function supervise(
  config: Omit<RoleInput, "deadlineMs"> & {
    preparationDeadlineMs: number;
    deadlineMs: number | null;
  },
  dir: string,
) {
  if (config.preparationDeadlineMs === undefined)
    throw Error("role_deadline_exhausted");
  prepareGuest(config.preparationDeadlineMs);
  let retained = 0,
    truncated = false,
    timedOut = false,
    childError = false,
    streamError = false,
    exit = null,
    stop = false;
  const chunks: Record<StreamKind, Buffer[]> = { stdout: [], stderr: [] };
  const launch = {
    token: config.token,
    generation: config.generation,
    role: config.role,
    supervisorPid: process.pid,
    supervisorBirth:
      stat(process.pid)?.birth ??
      (() => {
        throw Error("role_supervisor_stat_unknown");
      })(),
    phase: "launching",
  };
  const saveLaunch = () => {
    fs.writeFileSync(`${dir}/launch.tmp`, JSON.stringify(launch));
    fs.renameSync(`${dir}/launch.tmp`, `${dir}/launch.json`);
  };
  if (dir) saveLaunch();
  const { child, launched } = launchGuest(config);
  child.on("error", () => {
    childError = true;
  });
  const closed = new Promise<boolean>((resolve) =>
    child.once("close", () => resolve(true)),
  );
  const exited = new Promise<boolean>((resolve) =>
    child.once("exit", (code, sig) => {
      exit = code ?? (sig ? -1 : null);
      resolve(true);
    }),
  );
  const budget = config.maxOutputBytes;
  function consume(kind: StreamKind, data: Buffer) {
    if (dir) {
      // Each stream owns a rolling tail; the two files together never exceed budget.
      const limit = Math.floor(budget / 2);
      const path = `${dir}/${kind}`;
      const previous = readTail(path, limit);
      const tail =
        limit === 0
          ? Buffer.alloc(0)
          : data.length >= limit
            ? data.subarray(data.length - limit)
            : Buffer.concat([previous, data]).subarray(-limit);
      if (previous.length + data.length > limit)
        fs.writeFileSync(`${dir}/truncated`, "1");
      fs.writeFileSync(path, tail);
    } else {
      const kept = data.subarray(0, Math.max(0, budget - retained));
      if (kept.length) chunks[kind].push(Buffer.from(kept));
      retained += kept.length;
      if (kept.length !== data.length) truncated = true;
    }
  }
  // Redact before the bounded rolling files, including split writes. Each pipe
  // retains at most key.length-1 bytes; ordinary output drains immediately.
  const key = config.env.BETTER_AUTH_SECRET
    ? Buffer.from(config.env.BETTER_AUTH_SECRET)
    : null;
  const pending = { stdout: Buffer.alloc(0), stderr: Buffer.alloc(0) };
  function redact(kind: StreamKind, data: Buffer, final = false) {
    if (!key) return data;
    let bytes = Buffer.concat([pending[kind], data]);
    let offset = 0;
    const safe: Buffer[] = [];
    for (;;) {
      const match = bytes.indexOf(key, offset);
      if (match < 0) break;
      safe.push(bytes.subarray(offset, match), Buffer.from("[REDACTED]"));
      offset = match + key.length;
    }
    bytes = bytes.subarray(offset);
    let held = 0;
    if (!final) {
      for (let n = Math.min(bytes.length, key.length - 1); n > 0; n--) {
        if (bytes.subarray(bytes.length - n).equals(key.subarray(0, n))) {
          held = n;
          break;
        }
      }
    }
    pending[kind] = Buffer.from(bytes.subarray(bytes.length - held));
    safe.push(bytes.subarray(0, bytes.length - held));
    return Buffer.concat(safe);
  }
  child.stdout.on("error", () => {
    streamError = true;
  });
  child.stderr.on("error", () => {
    streamError = true;
  });
  const drain = (kind: StreamKind, data: Buffer) => {
    try {
      consume(kind, key ? redact(kind, data) : data);
    } catch {
      streamError = true;
      stop = true;
      if (child.pid !== undefined) signal(child.pid, "SIGTERM");
    }
  };
  child.stdout.on("data", (data) => drain("stdout", data));
  child.stderr.on("data", (data) => drain("stderr", data));
  if (key)
    for (const kind of ["stdout", "stderr"] as const)
      child[kind].on("end", () => {
        try {
          consume(kind, redact(kind, Buffer.alloc(0), true));
        } catch {
          streamError = true;
          stop = true;
          if (child.pid !== undefined) signal(child.pid, "SIGTERM");
        }
      });
  await new Promise((resolve) => {
    child.once("spawn", resolve);
    child.once("error", resolve);
  });
  const launchResult = await launched;
  if (launchResult.kind === "not_started") childError = true;
  if (childError) {
    if (dir) {
      launch.phase = "failed";
      saveLaunch();
    } else emit({ kind: "not_started" });
    return;
  }
  const pid = child.pid;
  if (pid === undefined) throw Error("role_launch_unknown");
  const record = {
    token: config.token,
    generation: config.generation,
    role: config.role,
    pid,
    birth: stat(pid)?.birth ?? null,
    supervisorPid: process.pid,
    supervisorBirth:
      stat(process.pid)?.birth ??
      (() => {
        throw Error("role_supervisor_stat_unknown");
      })(),
    argv: config.argv,
    cwd: config.cwd,
    ...(config.runtimeIdentity
      ? { runtimeIdentity: config.runtimeIdentity }
      : {}),
  };
  if (dir) {
    fs.writeFileSync(`${dir}/record.tmp`, JSON.stringify(record));
    fs.renameSync(`${dir}/record.tmp`, `${dir}/record.json`);
    // An IPC loss does not discard the owned child. The published record remains
    // inspectable while this supervisor settles the entire group.
    process.on("error", () => {});
    if (process.connected && process.send)
      process.send(record, () => {
        if (process.connected) process.disconnect();
      });
  }
  const abort = () => {
    stop = true;
    signal(pid, "SIGTERM");
  };
  process.on("SIGTERM", abort);
  process.on("SIGINT", abort);
  // Parent exit is not enough: explicitly settle every live owned group member.
  const stopAt =
    config.deadlineMs === null
      ? Infinity
      : config.deadlineMs - config.cleanupMs;
  while (exit === null && !stop && Date.now() < stopAt) await pause(10);
  timedOut = !stop && Date.now() >= stopAt;
  if (members(pid).length) {
    signal(pid, "SIGTERM");
    const grace = Date.now() + Math.floor(config.cleanupMs / 2);
    while (members(pid).length && Date.now() < grace) await pause(10);
    if (members(pid).length) signal(pid, "SIGKILL");
    const killBy = Date.now() + Math.floor(config.cleanupMs / 2);
    while (members(pid).length && Date.now() < killBy) await pause(10);
  }
  const settled = members(pid).length === 0;
  if (settled) await boundedWait(exited, 50);
  // Allow buffered final output to drain. Escaped descendants retaining pipes
  // are an unknown result; do not wait for them beyond the original budget.
  const drainMs =
    config.deadlineMs === null
      ? config.cleanupMs
      : Math.max(
          0,
          Math.min(config.cleanupMs, config.deadlineMs - Date.now() - 50),
        );
  const pipesClosed = await boundedWait(closed, drainMs);
  // Escaped sessions may retain these pipes; never await close indefinitely.
  child.stdout.destroy();
  child.stderr.destroy();
  process.removeListener("SIGTERM", abort);
  process.removeListener("SIGINT", abort);
  const result = {
    kind: "result",
    exit_code: exit ?? -1,
    stdout: Buffer.concat(chunks.stdout).toString("base64"),
    stderr: Buffer.concat(chunks.stderr).toString("base64"),
    timed_out: timedOut,
    truncated,
    execution_outcome:
      settled && pipesClosed && exit !== null && !streamError && !timedOut
        ? "completed"
        : "unknown",
  };
  if (dir)
    fs.writeFileSync(
      `${dir}/exit.json`,
      JSON.stringify({
        exit_code: result.exit_code,
        execution_outcome: result.execution_outcome,
      }),
    );
  else emit(result);
}
try {
  if (input.authSecretFromStdin) await readAuthSecret();
  if (input.mode === "start" || input.mode === "stop") {
    if (!roleInput) throw Error("invalid_role");
    const dir = rolePath();
    fs.mkdirSync(`${ROOT}/${input.generation}`, { recursive: true });
    const remaining = input.deadlineMs - Date.now();
    if (remaining <= 0) throw Error("role_deadline_exhausted");
    // Stable lock inode lives outside retired role data. --close prevents the
    // detached supervisor from retaining it. Kernel release handles caller loss.
    const lock = spawn(
      "flock",
      [
        "--exclusive",
        "--close",
        "--wait",
        String(remaining / 1000),
        `${dir}.lock`,
        process.execPath,
        fileURLToPath(import.meta.url),
        `locked-${mode}`,
        encoded ?? "",
      ],
      { stdio: ["pipe", "inherit", "inherit"] },
    );
    lock.stdin.end(authSecret ?? "");
    process.exitCode = await new Promise((resolve, reject) => {
      lock.once("error", reject);
      lock.once("exit", (code) => resolve(code ?? 70));
    });
  } else if (input.mode === "generation") {
    fs.mkdirSync(ROOT, { recursive: true });
    const path = `${ROOT}/generation`;
    const temp = `${ROOT}/${input.token}`;
    fs.writeFileSync(temp, input.token, { flag: "wx" });
    try {
      fs.linkSync(temp, path);
    } catch (error) {
      if (errorCode(error) !== "EEXIST") throw error;
    } finally {
      fs.unlinkSync(temp);
    }
    const generation = readRecord(path);
    if (!/^[0-9a-f-]{36}$/.test(generation)) throw Error("invalid_generation");
    emit({ generation });
  } else if (input.mode === "foreground") emit(await foreground(input));
  else if (input.mode === "command-inspect") emit(await inspectCommand(input));
  else if (input.mode === "command-wait") emit(await waitCommand(input));
  else if (input.mode === "command-cancel") emit(await cancelCommand(input));
  else if (input.mode === "command-init") await commandInit(input);
  else if (input.mode === "role-run")
    await supervise(
      {
        ...input,
        preparationDeadlineMs: input.deadlineMs,
        deadlineMs: input.roleDeadlineMs,
      },
      rolePath(),
    );
  else {
    if (!roleInput) throw Error("invalid_role");
    const dir = rolePath();
    if (input.mode === "locked-start") {
      if (Date.now() >= input.deadlineMs)
        throw Error("role_deadline_exhausted");
      fs.mkdirSync(`${ROOT}/${input.generation}`, { recursive: true });
      try {
        fs.mkdirSync(dir);
      } catch (error) {
        if (errorCode(error) !== "EEXIST") throw error;
        let previous = inspect(dir);
        while (
          previous.state === "launching" &&
          Date.now() < input.deadlineMs
        ) {
          await pause(10);
          previous = inspect(dir);
        }
        if (previous.state === "running") {
          emit(previous);
          process.exit(0);
        }
        if (!["exited", "failed"].includes(previous.state))
          throw Error("role_launch_unknown");
        if (Date.now() >= input.deadlineMs)
          throw Error("role_deadline_exhausted");
        fs.rmSync(dir, { recursive: true });
        fs.mkdirSync(dir);
      }
      if (Date.now() >= input.deadlineMs)
        throw Error("role_deadline_exhausted");
      const child = spawn(
        process.execPath,
        [fileURLToPath(import.meta.url), "role-run", encoded ?? ""],
        {
          cwd: "/workspace",
          env: { PATH: "/usr/sbin:/usr/bin:/sbin:/bin" },
          detached: true,
          stdio: ["pipe", "ignore", "ignore", "ipc"],
        },
      );
      child.stdin?.end(authSecret ?? "");
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(
          () => {
            child.unref();
            if (child.connected) child.disconnect();
            reject(Error("role_launch_unknown"));
          },
          Math.max(0, input.deadlineMs - Date.now()),
        );
        const fail = (error: unknown) => {
          clearTimeout(timer);
          reject(error);
        };
        child.once("message", (message: unknown) => {
          clearTimeout(timer);
          emit({ ...parseRoleIdentity(message), state: "running" });
          if (child.connected) child.disconnect();
          child.unref();
          resolve();
        });
        child.once("error", fail);
        child.once("exit", () => fail(Error("role_launch_unknown")));
      });
    } else if (!fs.existsSync(dir)) emit(null);
    else if (input.mode === "inspect") {
      let record = inspect(dir);
      while (record.state === "launching" && Date.now() < input.deadlineMs) {
        await pause(10);
        record = inspect(dir);
      }
      if (record.state === "launching") throw Error("role_launch_unknown");
      emit(record.state === "failed" ? null : record);
    } else if (input.mode === "locked-stop") {
      if (Date.now() >= input.deadlineMs)
        throw Error("role_deadline_exhausted");
      const record = inspect(dir);
      if (
        input.expectedToken !== undefined &&
        input.expectedToken !== record.token
      )
        throw Error("role_ownership_changed");
      if (record.state === "running") {
        try {
          process.kill(record.supervisorPid, "SIGTERM");
        } catch (error) {
          if (errorCode(error) !== "ESRCH" || inspect(dir).state !== "exited")
            throw error;
        }
      }
      while (inspect(dir).state === "running" && Date.now() < input.deadlineMs)
        await pause(10);
      const stopped = inspect(dir);
      if (!["exited", "failed"].includes(stopped.state))
        throw Error("role_stop_unknown");
      fs.rmSync(dir, { recursive: true });
      emit(true);
    } else if (input.mode === "logs") {
      // Output is retained independently of /proc identity. Never signal or
      // relaunch a process while reading its bounded tail.
      let record = null;
      try {
        record = JSON.parse(readRecord(`${dir}/record.json`));
      } catch {
        // Record corruption/read failure does not revoke access to retained
        // output under this exact generation/role directory.
      }
      let status = "unknown";
      try {
        const observed = inspect(dir).state;
        if (observed === "running" || observed === "exited") status = observed;
      } catch {
        // The identity failure belongs to inspect; the log bytes remain useful.
      }
      if (
        typeof record?.token !== "string" &&
        !fs.existsSync(`${dir}/stdout`) &&
        !fs.existsSync(`${dir}/stderr`)
      )
        throw Error("role_logs_unavailable");
      let truncated = fs.existsSync(`${dir}/truncated`);
      const read = (name: string) =>
        readTail(`${dir}/${name}`, Math.floor(input.maxOutputBytes / 2), () => {
          truncated = true;
        }).toString("base64");
      const stdout = read("stdout"),
        stderr = read("stderr");
      emit({
        process_id: typeof record?.token === "string" ? record.token : null,
        stdout,
        stderr,
        truncated,
        status,
      });
    } else throw Error("invalid_mode");
  }
} catch (error) {
  const categories = new Set([
    "role_identity_unknown",
    "role_child_birth_unknown",
    "role_supervisor_birth_unknown",
    "role_supervisor_stat_unknown",
    "role_supervisor_command_unknown",
    "role_launch_unknown",
    "role_group_survived",
    "role_stop_unknown",
    "role_ownership_changed",
    "role_generation_changed",
    "role_deadline_exhausted",
    "record_invalid",
  ]);
  // Keep native infrastructure reasons in the same bounded private stderr pipe.
  // Customer command streams still use their separate output allocation.
  const code = errorCode(error);
  let reason =
    error instanceof SyntaxError
      ? "SyntaxError: record_invalid"
      : categories.has(errorMessage(error))
        ? `${errorMessage(error)}${code && /^[A-Z_]+$/.test(code) ? ` (${code})` : ""}`
        : `${errorName(error)}: ${errorMessage(error)}${code ? ` (${code})` : ""}`;
  if (authSecret) reason = reason.split(authSecret).join("[REDACTED]");
  const bytes = Buffer.from(reason);
  if (bytes.length > 4096)
    reason = bytes.subarray(0, 4096).toString("utf8").replace(/\S+$/, "");
  process.stderr.write(reason);
  process.exitCode = 70;
}

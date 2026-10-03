// Image-owned process supervision. Runtime records and customer output are untrusted.

import { spawn } from "node:child_process";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const [mode, encoded] = process.argv.slice(2);
const input = JSON.parse(encoded);
const ROOT = "/workspace/.vibeeasy-runtime";
function readTail(path, limit, onClip = () => {}) {
  let fd;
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
    if (error.code === "ENOENT") return Buffer.alloc(0);
    throw error;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}
async function boundedWait(promise, ms) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((resolve) => {
        timer = setTimeout(() => resolve(false), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function stat(pid) {
  try {
    const contents = fs.readFileSync(`/proc/${pid}/stat`, "utf8");
    const fields = contents
      .slice(contents.lastIndexOf(")") + 1)
      .trim()
      .split(/\s+/);
    return { state: fields[0], group: Number(fields[2]), birth: fields[19] };
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}
function members(group) {
  return fs
    .readdirSync("/proc")
    .filter((name) => /^\d+$/.test(name))
    .map(Number)
    .map((pid) => ({ pid, ...stat(pid) }))
    .filter((row) => row.group === group && row.state !== "Z");
}
function signal(group, name) {
  try {
    process.kill(-group, name);
  } catch (error) {
    if (error.code !== "ESRCH") throw error;
  }
}
const rolePath = () => {
  if (
    !["dev", "semantic"].includes(input.role) ||
    !/^[0-9a-f-]{36}$/.test(input.generation)
  )
    throw Error("invalid_role");
  if (readRecord(`${ROOT}/generation`) !== input.generation)
    throw Error("role_generation_changed");
  return `${ROOT}/${input.generation}/${input.role}`;
};
function readRecord(path) {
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
function supervisorAlive(record) {
  const current = stat(record.supervisorPid);
  if (!current || current.state === "Z") return false;
  if (current.birth !== record.supervisorBirth)
    throw Error("role_identity_unknown");
  const args = fs
    .readFileSync(`/proc/${record.supervisorPid}/cmdline`, "utf8")
    .split("\0");
  const [script, mode, encoded] = args.slice(-4, -1);
  const config = JSON.parse(encoded);
  if (
    script !== fileURLToPath(import.meta.url) ||
    mode !== "role-run" ||
    config.token !== record.token ||
    config.generation !== record.generation ||
    config.role !== record.role ||
    (record.argv &&
      (JSON.stringify(config.argv) !== JSON.stringify(record.argv) ||
        config.cwd !== record.cwd))
  )
    throw Error("role_identity_unknown");
  return true;
}
function identity(record) {
  if (
    record.generation !== input.generation ||
    record.role !== input.role ||
    !/^[0-9a-f-]{36}$/.test(record.token) ||
    !Number.isSafeInteger(record.supervisorPid) ||
    record.supervisorPid <= 0 ||
    !/^\d+$/.test(record.supervisorBirth)
  )
    throw Error("role_identity_unknown");
}
function inspect(dir) {
  let record;
  try {
    record = JSON.parse(readRecord(`${dir}/record.json`));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    const launch = JSON.parse(readRecord(`${dir}/launch.json`));
    identity(launch);
    if (supervisorAlive(launch)) return { ...launch, state: "launching" };
    // Only an explicit spawn error proves no child was ever admitted.
    if (launch.phase === "failed") return { ...launch, state: "failed" };
    throw Error("role_launch_unknown");
  }
  if (
    record.generation !== input.generation ||
    record.role !== input.role ||
    !Number.isSafeInteger(record.pid) ||
    record.pid <= 0 ||
    (record.birth !== null && !/^\d+$/.test(record.birth)) ||
    !Number.isSafeInteger(record.supervisorPid)
  )
    throw Error("role_identity_unknown");
  identity(record);
  const child = stat(record.pid);
  if (child && child.birth !== record.birth)
    throw Error("role_identity_unknown");
  if (supervisorAlive(record)) return { ...record, state: "running" };
  if (members(record.pid).length) throw Error("role_group_survived");
  return { ...record, state: "exited" };
}
function emit(value) {
  process.stdout.write(JSON.stringify(value));
}
async function supervise(config, dir) {
  let retained = 0,
    truncated = false,
    timedOut = false,
    childError = false,
    streamError = false,
    exit = null,
    stop = false;
  const chunks = { stdout: [], stderr: [] };
  const launch = {
    token: config.token,
    generation: config.generation,
    role: config.role,
    supervisorPid: process.pid,
    supervisorBirth: stat(process.pid).birth,
    phase: "launching",
  };
  const saveLaunch = () => {
    fs.writeFileSync(`${dir}/launch.tmp`, JSON.stringify(launch));
    fs.renameSync(`${dir}/launch.tmp`, `${dir}/launch.json`);
  };
  if (dir) saveLaunch();
  const child = spawn(config.argv[0], config.argv.slice(1), {
    cwd: config.cwd,
    env: config.env,
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.on("error", () => {
    childError = true;
  });
  const closed = new Promise((resolve) =>
    child.once("close", () => resolve(true)),
  );
  const exited = new Promise((resolve) =>
    child.once("exit", (code, sig) => {
      exit = code ?? (sig ? -1 : null);
      resolve();
    }),
  );
  const budget = config.maxOutputBytes;
  function consume(kind, data) {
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
  child.stdout.on("error", () => {
    streamError = true;
  });
  child.stderr.on("error", () => {
    streamError = true;
  });
  const drain = (kind, data) => {
    try {
      consume(kind, data);
    } catch {
      streamError = true;
      stop = true;
      signal(child.pid, "SIGTERM");
    }
  };
  child.stdout.on("data", (data) => drain("stdout", data));
  child.stderr.on("data", (data) => drain("stderr", data));
  await new Promise((resolve) => {
    child.once("spawn", resolve);
    child.once("error", resolve);
  });
  if (childError) {
    if (dir) {
      launch.phase = "failed";
      saveLaunch();
    } else emit({ kind: "not_started" });
    return;
  }
  const record = {
    token: config.token,
    generation: config.generation,
    role: config.role,
    pid: child.pid,
    birth: stat(child.pid)?.birth ?? null,
    supervisorPid: process.pid,
    supervisorBirth: stat(process.pid).birth,
    argv: config.argv,
    cwd: config.cwd,
  };
  if (dir) {
    fs.writeFileSync(`${dir}/record.tmp`, JSON.stringify(record));
    fs.renameSync(`${dir}/record.tmp`, `${dir}/record.json`);
    // An IPC loss does not discard the owned child. The published record remains
    // inspectable while this supervisor settles the entire group.
    process.on("error", () => {});
    if (process.connected)
      process.send(record, () => {
        if (process.connected) process.disconnect();
      });
  }
  const abort = () => {
    stop = true;
    signal(child.pid, "SIGTERM");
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
  if (members(child.pid).length) {
    signal(child.pid, "SIGTERM");
    const grace = Date.now() + Math.floor(config.cleanupMs / 2);
    while (members(child.pid).length && Date.now() < grace) await pause(10);
    if (members(child.pid).length) signal(child.pid, "SIGKILL");
    const killBy = Date.now() + Math.floor(config.cleanupMs / 2);
    while (members(child.pid).length && Date.now() < killBy) await pause(10);
  }
  const settled = members(child.pid).length === 0;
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
  if (mode === "start" || mode === "stop") {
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
        encoded,
      ],
      { stdio: "inherit" },
    );
    process.exitCode = await new Promise((resolve, reject) => {
      lock.once("error", reject);
      lock.once("exit", (code) => resolve(code ?? 70));
    });
  } else if (mode === "generation") {
    fs.mkdirSync(ROOT, { recursive: true });
    const path = `${ROOT}/generation`;
    const temp = `${ROOT}/${input.token}`;
    fs.writeFileSync(temp, input.token, { flag: "wx" });
    try {
      fs.linkSync(temp, path);
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    } finally {
      fs.unlinkSync(temp);
    }
    const generation = readRecord(path);
    if (!/^[0-9a-f-]{36}$/.test(generation)) throw Error("invalid_generation");
    emit({ generation });
  } else if (mode === "foreground") await supervise(input, null);
  else if (mode === "role-run")
    await supervise({ ...input, deadlineMs: input.roleDeadlineMs }, rolePath());
  else {
    const dir = rolePath();
    if (mode === "locked-start") {
      if (Date.now() >= input.deadlineMs)
        throw Error("role_deadline_exhausted");
      fs.mkdirSync(`${ROOT}/${input.generation}`, { recursive: true });
      try {
        fs.mkdirSync(dir);
      } catch (error) {
        if (error.code !== "EEXIST") throw error;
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
        [fileURLToPath(import.meta.url), "role-run", encoded],
        {
          cwd: "/workspace",
          env: input.env,
          detached: true,
          stdio: ["ignore", "ignore", "ignore", "ipc"],
        },
      );
      await new Promise((resolve, reject) => {
        const timer = setTimeout(
          () => {
            child.unref();
            if (child.connected) child.disconnect();
            reject(Error("role_launch_unknown"));
          },
          Math.max(0, input.deadlineMs - Date.now()),
        );
        const fail = (error) => {
          clearTimeout(timer);
          reject(error);
        };
        child.once("message", (record) => {
          clearTimeout(timer);
          emit({ ...record, state: "running" });
          if (child.connected) child.disconnect();
          child.unref();
          resolve();
        });
        child.once("error", fail);
        child.once("exit", () => fail(Error("role_launch_unknown")));
      });
    } else if (!fs.existsSync(dir)) emit(null);
    else if (mode === "inspect") {
      let record = inspect(dir);
      while (record.state === "launching" && Date.now() < input.deadlineMs) {
        await pause(10);
        record = inspect(dir);
      }
      if (record.state === "launching") throw Error("role_launch_unknown");
      emit(record.state === "failed" ? null : record);
    } else if (mode === "locked-stop") {
      if (Date.now() >= input.deadlineMs)
        throw Error("role_deadline_exhausted");
      const record = inspect(dir);
      if (
        input.expectedToken !== undefined &&
        input.expectedToken !== record.token
      )
        throw Error("role_ownership_changed");
      if (record.state === "running")
        process.kill(record.supervisorPid, "SIGTERM");
      while (inspect(dir).state === "running" && Date.now() < input.deadlineMs)
        await pause(10);
      const stopped = inspect(dir);
      if (!["exited", "failed"].includes(stopped.state))
        throw Error("role_stop_unknown");
      fs.rmSync(dir, { recursive: true });
      emit(true);
    } else if (mode === "logs") {
      const record = inspect(dir);
      let truncated = fs.existsSync(`${dir}/truncated`);
      const read = (name) =>
        readTail(`${dir}/${name}`, Math.floor(input.maxOutputBytes / 2), () => {
          truncated = true;
        }).toString("base64");
      const stdout = read("stdout"),
        stderr = read("stderr");
      emit({
        process_id: record.token,
        stdout,
        stderr,
        truncated,
        status: record.state,
      });
    } else throw Error("invalid_mode");
  }
} catch {
  process.stderr.write("supervision_failed");
  process.exitCode = 70;
}

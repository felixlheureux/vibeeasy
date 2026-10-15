// Disposable executable proof, never shipped in a runtime image. Invoked using
// node --input-type=module -e <this source> <action> <JSON configuration>.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";

const [selector, encoded] = process.argv.slice(1);
const action = selector.replace(/^proof:/, "");
const config = JSON.parse(encoded);
assert.match(config.execution, /^[0-9a-f-]{36}$/);
assert.match(config.generation, /^[0-9a-f-]{36}$/);
const root = `/run/vibeeasy-ownership-proof-${config.execution}`;
const source = `/workspace/project/.namespace-proof-${config.execution}`;
const pause = () => new Promise((resolve) => setTimeout(resolve, 10));
async function until(check, timeout = 5000) {
  const deadline = Date.now() + timeout;
  while (!check()) {
    assert.ok(Date.now() < deadline, "namespace proof condition deadline");
    await pause();
  }
}
function command(argv) {
  const result = spawnSync(argv[0], argv.slice(1), {
    timeout: 3000,
    maxBuffer: 4096,
    encoding: "utf8",
  });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}
function publish(name, value) {
  fs.writeFileSync(`${root}/${name}.tmp`, JSON.stringify(value), {
    mode: 0o600,
  });
  fs.renameSync(`${root}/${name}.tmp`, `${root}/${name}.json`);
}
function read(name) {
  try {
    return JSON.parse(fs.readFileSync(`${root}/${name}.json`, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}
function decide(value) {
  // One immutable native admission decision. Cancellation winning this link
  // prevents a paused/late init from ever launching customer code.
  const temporary = `${root}/decision-${process.pid}`;
  fs.writeFileSync(temporary, value, { mode: 0o600 });
  try {
    fs.linkSync(temporary, `${root}/decision`);
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  } finally {
    fs.unlinkSync(temporary);
  }
  return fs.readFileSync(`${root}/decision`, "utf8");
}
function inspect() {
  const intent = read("intent");
  assert.deepEqual(intent, config, "trusted execution/generation mismatch");
  const record = read("record");
  if (!record) return { activity: "unknown", phase: "starting" };
  assert.equal(fs.statSync(`${root}/pid`).ino, record.namespaceInode);
  assert.equal(
    fs.statfsSync(`${root}/proc`).type,
    0x9fa0,
    "protected proc mount missing",
  );
  const directory = fs.opendirSync(`${root}/proc`);
  let hasProcesses = false;
  try {
    for (;;) {
      const entry = directory.readSync();
      if (entry === null) break;
      if (/^\d+$/.test(entry.name)) {
        hasProcesses = true;
        break;
      }
    }
  } finally {
    directory.closeSync();
  }
  // A dead pinned namespace cannot admit another process. Empty proc alone is
  // insufficient: it could otherwise be an unmounted directory or startup gap.
  const probe = hasProcesses
    ? null
    : spawnSync("nsenter", [`--pid=${root}/pid`, "/bin/true"], {
        timeout: 3000,
        maxBuffer: 4096,
        encoding: "utf8",
      });
  if (probe?.error) throw probe.error;
  const dead =
    probe?.status === 1 && /Cannot allocate memory/.test(probe.stderr);
  return {
    activity: dead && !hasProcesses ? "settled" : "active",
    phase: record.phase,
    namespaceInode: record.namespaceInode,
    empty: !hasProcesses,
    terminal: read("terminal"),
    starts: fs.existsSync(`${source}/starts`)
      ? fs.readFileSync(`${source}/starts`, "utf8")
      : "",
    partial: fs.existsSync(`${source}/partial`)
      ? fs.readFileSync(`${source}/partial`, "utf8")
      : null,
    denied: fs.existsSync(`${source}/denied`),
    escapedReady: fs.existsSync(`${source}/escaped-ready`),
    runtime: record.runtime,
  };
}

if (action === "init") {
  assert.equal(process.pid, 1, "command owner must be namespace init");
  command(["mount", "-t", "proc", "proc", `${root}/proc`]);
  const namespaceInode = fs.statSync("/proc/self/ns/pid").ino;
  publish("record", {
    phase: "ready",
    namespaceInode,
    runtime: {
      kernel: fs.readFileSync("/proc/sys/kernel/osrelease", "utf8").trim(),
      utilLinux: command(["unshare", "--version"]).trim(),
      node: process.version,
    },
  });
  let finishing = false;
  const finish = (reason, exitCode = null) => {
    if (finishing) return;
    finishing = true;
    publish("terminal", { reason, exitCode });
    // Namespace-init death is the kernel descendant barrier. The observer still
    // requires dead namespace + empty protected proc before calling it settled.
    process.exit(0);
  };
  process.on("SIGTERM", () => finish("cancelled"));
  const timer = setInterval(() => {
    if (fs.existsSync(`${root}/cancel`)) finish("cancelled");
  }, 10);
  setTimeout(() => finish("timed_out"), config.timeoutMs);
  if (config.deferLaunch) {
    await until(
      () => fs.existsSync(`${root}/go`) || fs.existsSync(`${root}/cancel`),
      config.timeoutMs,
    );
  }
  if (decide("admitted") !== "admitted" || fs.existsSync(`${root}/cancel`))
    finish("cancelled");
  fs.mkdirSync(source, { mode: 0o777 });
  fs.chmodSync(source, 0o777);
  const child = String.raw`
    const fs = require('node:fs');
    const {spawn} = require('node:child_process');
    const source = process.argv[1], root = process.argv[2], mode = process.argv[3];
    const status = fs.readFileSync('/proc/self/status', 'utf8');
    if (process.geteuid() !== 65534 || !/^CapEff:\s+0+$/m.test(status) || !/^NoNewPrivs:\s+1$/m.test(status)) throw Error('guest privilege boundary missing');
    for (const file of ['cancel', 'decision', 'intent.json', 'record.json', 'terminal.json']) {
      try { fs.writeFileSync(root + '/' + file, 'forged'); throw Error('guest wrote trusted control'); }
      catch (error) { if (error.code !== 'EACCES') throw error; }
    }
    fs.writeFileSync(source + '/denied', 'root control denied');
    fs.appendFileSync(source + '/starts', '1');
    fs.writeFileSync(source + '/partial', 'partial source survives');
    const escaped = spawn('setsid', ['node', '-e',
      "const fs=require('node:fs');const source=process.argv[1];fs.writeFileSync(source+'/escaped-ready','1');process.on('SIGTERM',()=>{});const end=Date.now()+15000;const timer=setInterval(()=>{fs.writeFileSync(source+'/escaped-write','live');if(Date.now()>end)clearInterval(timer)},10)",
      source], {stdio:'ignore'});
    escaped.unref();
    const deadline=Date.now()+3000;
    const timer=setInterval(()=>{
      if(fs.existsSync(source+'/escaped-ready')) {
        clearInterval(timer);
        if(mode==='nonzero') process.exit(7);
        else setInterval(()=>{},100);
      } else if(Date.now()>deadline) process.exit(72);
    },10);
  `;
  const processHandle = spawn(
    "setpriv",
    [
      "--reuid=65534",
      "--regid=65534",
      "--clear-groups",
      "--bounding-set=-all",
      "--inh-caps=-all",
      "--ambient-caps=-all",
      "--no-new-privs",
      "--",
      "node",
      "-e",
      child,
      source,
      root,
      config.mode,
    ],
    { stdio: "ignore", env: { PATH: process.env.PATH } },
  );
  processHandle.once("error", () => finish("launch_failed"));
  processHandle.once("exit", (code) => finish("exited", code));
  // Keep the timer referenced until namespace shutdown; no guest data controls it.
  void timer;
} else if (action === "start") {
  let created = false;
  try {
    fs.mkdirSync(root, { mode: 0o700 });
    created = true;
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  }
  if (created) {
    assert.ok(config.timeoutMs >= 1000 && config.timeoutMs <= 20000);
    publish("intent", config);
    // Pin the namespace inode independently of process lifetime. Private parent
    // propagation is required by util-linux's persistent namespace operation.
    command(["mount", "--bind", root, root]);
    command(["mount", "--make-private", root]);
    fs.writeFileSync(`${root}/pid`, "");
    fs.mkdirSync(`${root}/proc`);
    const controller = fs.readFileSync(config.fixture, "utf8");
    fs.writeFileSync(`${root}/controller.mjs`, controller, { mode: 0o600 });
    const handle = spawn(
      "unshare",
      [
        `--pid=${root}/pid`,
        "--fork",
        "node",
        "--input-type=module",
        "-e",
        controller,
        "--",
        "proof:init",
        encoded,
      ],
      { detached: true, stdio: "ignore", env: { PATH: process.env.PATH } },
    );
    handle.unref();
    await until(() => read("record") !== null);
  }
  process.stdout.write(JSON.stringify({ created, ...inspect() }));
} else if (["inspect", "cancel", "go", "cleanup"].includes(action)) {
  assert.deepEqual(
    read("intent"),
    config,
    "trusted execution/generation mismatch",
  );
  if (action === "cancel" || action === "cleanup") {
    decide("cancelled");
    fs.writeFileSync(`${root}/cancel`, "1", { mode: 0o600 });
  }
  if (action === "go") fs.writeFileSync(`${root}/go`, "1", { mode: 0o600 });
  if (action === "cleanup") {
    await until(() => inspect().activity === "settled");
    command(["umount", `${root}/proc`]);
    command(["umount", `${root}/pid`]);
    command(["umount", root]);
    fs.rmSync(root, { recursive: true });
    fs.rmSync(source, { recursive: true, force: true });
    process.stdout.write(JSON.stringify({ cleaned: true }));
  } else process.stdout.write(JSON.stringify(inspect()));
} else throw Error("Unknown namespace proof action");

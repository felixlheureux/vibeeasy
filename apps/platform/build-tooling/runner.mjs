import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chownSync,
  closeSync,
  constants,
  existsSync,
  fstatSync,
  lstatSync,
  mkdirSync,
  opendirSync,
  openSync,
  readFileSync,
  readSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { readBundle } from "../migration-tooling/runner.mjs";

const fail = () => {
  throw new Error("build_runner_rejected");
};
const safePath = (value) =>
  /^[A-Za-z0-9_@+.,/-]+$/.test(value) &&
  !value.startsWith("/") &&
  value.split("/").every((p) => p && p !== "." && p !== "..");
function regular(path, maxBytes) {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.nlink !== 1 || stat.size > maxBytes) fail();
    const bytes = Buffer.alloc(stat.size + 1);
    let size = 0;
    while (size < bytes.length) {
      const count = readSync(fd, bytes, size, bytes.length - size, null);
      if (count === 0) break;
      size += count;
    }
    if (size !== stat.size || fstatSync(fd).size !== stat.size) fail();
    return bytes.subarray(0, size);
  } finally {
    closeSync(fd);
  }
}
/** No hooks, filters, replacement refs, lazy fetch or customer Git configuration. */
export function materialize(root, target, sha, limits, deadlineMs, owner) {
  if (
    !/^[0-9a-f]{40}$/.test(sha) ||
    !lstatSync(join(root, ".git")).isDirectory()
  )
    fail();
  const git = (...args) => {
    const result = spawnSync(
      "git",
      ["--no-replace-objects", "--git-dir", join(root, ".git"), ...args],
      {
        cwd: "/tmp",
        env: {
          PATH: "/usr/local/bin:/usr/bin:/bin",
          HOME: "/tmp",
          GIT_CONFIG_NOSYSTEM: "1",
          GIT_CONFIG_GLOBAL: "/dev/null",
          GIT_NO_LAZY_FETCH: "1",
          GIT_TERMINAL_PROMPT: "0",
        },
        timeout: Math.max(1, deadlineMs - Date.now()),
        maxBuffer: limits.maxBuildArtifactBytes,
      },
    );
    if (result.status !== 0) fail();
    return result.stdout;
  };
  if (git("rev-parse", "HEAD").toString().trim() !== sha) fail();
  const entries = git("ls-tree", "-rz", "--full-tree", sha)
    .toString()
    .split("\0")
    .filter(Boolean);
  if (entries.length > limits.maxBuildFiles) fail();
  mkdirSync(target);
  const own = (path) => {
    if (owner !== undefined) chownSync(path, owner, owner);
  };
  own(target);
  let total = 0;
  for (const entry of entries) {
    const match = /^(100644|100755) blob ([0-9a-f]{40})\t(.+)$/.exec(entry);
    if (!match || !safePath(match[3]) || match[3].split("/").includes(".git"))
      fail();
    const path = match[3];
    let current = root;
    for (const part of path.split("/").slice(0, -1)) {
      current = join(current, part);
      if (!lstatSync(current).isDirectory()) fail();
    }
    const bytes = regular(join(root, path), limits.maxBuildFileBytes);
    total += bytes.length;
    if (
      total > limits.maxBuildArtifactBytes ||
      createHash("sha1")
        .update(`blob ${bytes.length}\0`)
        .update(bytes)
        .digest("hex") !== match[2]
    )
      fail();
    const destination = join(target, path);
    const parts = path.split("/").slice(0, -1);
    let parent = target;
    for (const part of parts) {
      parent = join(parent, part);
      if (!existsSync(parent)) {
        mkdirSync(parent);
        own(parent);
      }
    }
    writeFileSync(destination, bytes, {
      mode: match[1] === "100755" ? 0o755 : 0o644,
    });
    own(destination);
  }
  const pkg = JSON.parse(
    regular(join(target, "package.json"), limits.maxBuildFileBytes),
  );
  if (
    pkg.packageManager !== "pnpm@12.5.1" ||
    pkg.engines?.node !== "24.x" ||
    pkg.scripts?.build !== "vite build" ||
    !existsSync(join(target, "pnpm-lock.yaml"))
  )
    fail();
}
export async function command(
  argv,
  cwd,
  deadlineMs,
  maxOutputBytes,
  owner,
  offline,
) {
  if (deadlineMs <= Date.now()) fail();
  const child = spawn(argv[0], argv.slice(1), {
    cwd,
    detached: true,
    uid: owner,
    gid: owner,
    env: {
      PATH: "/usr/local/bin:/usr/bin:/bin",
      HOME: "/home/node",
      CI: "true",
      WRANGLER_SEND_METRICS: "false",
      WRANGLER_LOG_PATH: "/tmp/build-wrangler.log",
      npm_config_store_dir: "/pnpm/store",
      ...(offline ? { npm_config_offline: "true" } : {}),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let bytes = 0,
    overflow = false,
    expired = false;
  const kill = () => {
    try {
      if (child.pid) process.kill(-child.pid, "SIGKILL");
    } catch (error) {
      if (error.code !== "ESRCH") throw error;
    }
  };
  const timer = setTimeout(
    () => {
      expired = true;
      kill();
    },
    Math.max(1, deadlineMs - Date.now()),
  );
  const drain = (data) => {
    bytes += data.length;
    if (bytes > maxOutputBytes) {
      overflow = true;
      kill();
    }
  };
  child.stdout.on("data", drain);
  child.stderr.on("data", drain);
  try {
    const exit = await new Promise((resolve, reject) => {
      child.on("error", reject);
      child.on("exit", resolve);
    });
    // Retire ordinary descendants before collecting files; physical destruction
    // is still mandatory (detached/hostile descendants are not trusted).
    kill();
    if (exit !== 0 || overflow || expired) fail();
  } finally {
    clearTimeout(timer);
    kill();
  }
}
function names(path, maximum) {
  const directory = opendirSync(path);
  const result = [];
  try {
    for (;;) {
      const entry = directory.readSync();
      if (!entry) break;
      if (result.length >= maximum) fail();
      result.push(entry.name);
    }
  } finally {
    directory.closeSync();
  }
  return result;
}
export function collect(root, limits) {
  const dist = join(root, "dist");
  if (!lstatSync(dist).isDirectory()) fail();
  const directories = names(dist, limits.maxBuildFiles).filter(
    (name) => name !== "client",
  );
  if (
    directories.length !== 1 ||
    !safePath(directories[0]) ||
    !lstatSync(join(dist, directories[0])).isDirectory()
  )
    fail();
  const worker = join(dist, directories[0]);
  const config = JSON.parse(
    regular(join(worker, "wrangler.json"), limits.maxBuildFileBytes),
  );
  if (config.main !== "index.js") fail();
  let total = 0,
    count = 0;
  const walk = (base, prefix = "", modules = false) => {
    if (!lstatSync(join(base, prefix)).isDirectory()) fail();
    const files = [];
    for (const name of names(join(base, prefix), limits.maxBuildFiles).sort()) {
      if (++count > limits.maxBuildFiles) fail();
      if (modules && !prefix && [".vite", "wrangler.json"].includes(name))
        continue;
      const path = prefix ? `${prefix}/${name}` : name;
      if (!safePath(path) || path.length > 1024) fail();
      const stat = lstatSync(join(base, path));
      if (stat.isDirectory()) files.push(...walk(base, path, modules));
      else {
        const bytes = regular(join(base, path), limits.maxBuildFileBytes);
        total += bytes.length;
        if (total > limits.maxBuildArtifactBytes) fail();
        files.push({ path, bytes: bytes.toString("base64") });
      }
    }
    return files;
  };
  const modules = walk(worker, "", true),
    assets = walk(join(dist, "client"));
  if (
    !modules.some((f) => f.path === "index.js") ||
    !assets.some((f) => f.path === "index.html")
  )
    fail();
  return {
    version: 1,
    compatibilityDate: config.compatibility_date,
    compatibilityFlags: config.compatibility_flags ?? [],
    modules,
    assets,
  };
}
let buildStage = "source";
export function readBuildMigrations(root, input) {
  return input.databaseRequired === false
    ? []
    : readBundle(root, input.sha, input.migrationLimits, input.deadlineMs);
}
export async function build(input) {
  buildStage = "source";
  // Read immutable migration provenance before executing any customer code.
  const migrations = readBuildMigrations("/workspace/project", input);
  buildStage = "materialize";
  materialize(
    "/workspace/project",
    "/workspace/build",
    input.sha,
    input.limits,
    input.deadlineMs,
    1000,
  );
  // The build user receives only committed files; remove restored Git/ignored data.
  rmSync("/workspace/project", { recursive: true, force: true });
  buildStage = "install";
  await command(
    [
      "/opt/pnpm/pnpm",
      "install",
      "--frozen-lockfile",
      "--store-dir",
      "/pnpm/store",
      ...(input.offline ? ["--offline"] : []),
    ],
    "/workspace/build",
    input.deadlineMs,
    input.maxOutputBytes,
    1000,
    input.offline,
  );
  buildStage = "compile";
  await command(
    ["/opt/pnpm/pnpm", "exec", "vite", "build"],
    "/workspace/build",
    input.deadlineMs,
    input.maxOutputBytes,
    1000,
    input.offline,
  );
  buildStage = "collect";
  return { payload: collect("/workspace/build", input.limits), migrations };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    const result = await build(JSON.parse(readFileSync(0, "utf8")));
    process.stdout.write(JSON.stringify(result));
  } catch {
    process.stderr.write(`build_${buildStage}_rejected`);
    process.exitCode = 1;
  }
}

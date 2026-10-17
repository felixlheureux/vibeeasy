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
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readBundle } from "../migration-tooling/runner.mts";

const fail = () => {
  throw new Error("build_runner_rejected");
};
// Private diagnostics only: two fixed 8 KiB tails, independent of the kill quota.
export const BUILD_DIAGNOSTIC_TAIL_BYTES = 8 * 1024;
function outputTail() {
  const buffer = Buffer.alloc(BUILD_DIAGNOSTIC_TAIL_BYTES);
  let size = 0,
    total = 0;
  return {
    append(data) {
      total += data.length;
      const keep = Math.min(data.length, buffer.length);
      const previous = Math.min(size, buffer.length - keep);
      buffer.copy(buffer, 0, size - previous, size);
      data.copy(buffer, previous, data.length - keep);
      size = previous + keep;
    },
    value() {
      // Ignore an incomplete leading UTF-8 codepoint after rolling the buffer.
      let start = 0;
      while (start < size && (buffer[start] & 0xc0) === 0x80) start++;
      // Invalid UTF-8 can expand into replacement characters; cap decoded bytes too.
      let text = buffer.subarray(start, size).toString("utf8");
      while (Buffer.byteLength(text) > buffer.length) text = text.slice(1);
      return {
        text,
        bytes: total,
        truncated: total > size || start > 0 || Buffer.byteLength(text) < size,
      };
    },
  };
}
export function buildDiagnosticFrame(stage, error) {
  const detail = error?.buildDiagnostic;
  return `build_${stage}_rejected\n${JSON.stringify({
    version: 1,
    stage,
    reason: detail?.reason ?? "stage",
    exit_code: detail?.exit_code ?? null,
    stdout_tail: detail?.stdout_tail ?? "",
    stderr_tail: detail?.stderr_tail ?? "",
    stdout_bytes: detail?.stdout_bytes ?? 0,
    stderr_bytes: detail?.stderr_bytes ?? 0,
    truncated: detail?.truncated ?? false,
  })}`;
}
const safePath = (value) =>
  // Brackets are literal filename characters (Astro dynamic routes), never globs.
  /^[A-Za-z0-9_@+.,/[\]-]+$/.test(value) &&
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
    !existsSync(join(target, "pnpm-lock.yaml"))
  )
    fail();
  return buildProfile(pkg, target, limits);
}
export function buildProfile(pkg, root, limits) {
  if (pkg.scripts?.build === "vite build") return "vite-worker-v1";
  const dependencies = { ...pkg.devDependencies, ...pkg.dependencies };
  if (
    pkg.scripts?.build !== "astro build" ||
    dependencies.astro !== "6.4.8" ||
    dependencies["@astrojs/cloudflare"] !== "13.7.0" ||
    dependencies.wrangler !== "4.147.0" ||
    Object.keys(dependencies).some((name) =>
      /^@astrojs\/(node|netlify|vercel)$/.test(name),
    )
  )
    fail();
  regular(join(root, "astro.config.mjs"), limits.maxBuildFileBytes);
  return "astro-cloudflare-v1";
}
export function buildArgv(profile, cwd = "/workspace/build") {
  if (profile === "vite-worker-v1")
    return ["/opt/pnpm/pnpm", "exec", "vite", "build"];
  if (profile === "astro-cloudflare-v1")
    return [
      "/opt/pnpm/pnpm",
      "exec",
      "astro",
      "build",
      "--config",
      relative(
        realpathSync(cwd),
        fileURLToPath(new URL("./astro-profile.mjs", import.meta.url)),
      ),
    ];
  fail();
}
export function validateAstroConfig(config) {
  if (
    config?.adapter?.name !== "@astrojs/cloudflare" ||
    (config.output !== undefined && config.output !== "static") ||
    config.outDir !== undefined ||
    config.build !== undefined
  )
    fail();
  return config;
}
export async function command(
  argv,
  cwd,
  deadlineMs,
  maxOutputBytes,
  owner,
  offline,
  publicUrl,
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
      ASTRO_TELEMETRY_DISABLED: "1",
      WRANGLER_SEND_METRICS: "false",
      WRANGLER_LOG_PATH: "/tmp/build-wrangler.log",
      npm_config_store_dir: "/pnpm/store",
      ...(offline ? { npm_config_offline: "true" } : {}),
      ...(publicUrl === undefined ? {} : { VIBEEASY_PUBLIC_URL: publicUrl }),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let bytes = 0,
    overflow = false,
    expired = false;
  const stdout = outputTail(),
    stderr = outputTail();
  let deadlineReached;
  const drainDeadline = new Promise((resolve) => {
    deadlineReached = resolve;
  });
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
      deadlineReached();
    },
    Math.max(1, deadlineMs - Date.now()),
  );
  const drain = (tail, data) => {
    tail.append(data);
    bytes += data.length;
    if (bytes > maxOutputBytes && !overflow) {
      overflow = true;
      kill();
    }
  };
  child.stdout.on("data", (data) => drain(stdout, data));
  child.stderr.on("data", (data) => drain(stderr, data));
  let observedExit = null;
  const closed = new Promise((resolve) => child.on("close", resolve));
  try {
    const exit = await new Promise((resolve, reject) => {
      child.on("error", reject);
      child.on("exit", resolve);
    });
    observedExit = exit;
    // Retire ordinary descendants before collecting files; physical destruction
    // is still mandatory (detached/hostile descendants are not trusted).
    kill();
    // Escaped descendants can retain pipes; draining cannot extend the original deadline.
    await Promise.race([closed, drainDeadline]);
    if (exit !== 0 || overflow || expired) fail();
  } catch (error) {
    const out = stdout.value(),
      err = stderr.value();
    error.buildDiagnostic = {
      reason: expired
        ? "deadline"
        : overflow
          ? "output_limit"
          : observedExit === null
            ? "process"
            : "exit",
      exit_code: observedExit,
      stdout_tail: out.text,
      stderr_tail: err.text,
      stdout_bytes: out.bytes,
      stderr_bytes: err.bytes,
      truncated: out.truncated || err.truncated,
    };
    throw error;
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
export function collect(root, limits, profile = "vite-worker-v1") {
  if (!["vite-worker-v1", "astro-cloudflare-v1"].includes(profile)) fail();
  const astro = profile === "astro-cloudflare-v1";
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
  if (config.main !== (astro ? "entry.mjs" : "index.js")) fail();
  if (astro) {
    if (directories[0] !== "server") fail();
    validateAstroOutput(config);
  }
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
  if (astro) {
    if (
      !modules.some((f) => f.path === "entry.mjs") ||
      modules.some((f) => f.path === "index.js")
    )
      fail();
    const bytes = Buffer.from('export { default } from "./entry.mjs";\n');
    total += bytes.length;
    if (
      ++count > limits.maxBuildFiles ||
      bytes.length > limits.maxBuildFileBytes ||
      total > limits.maxBuildArtifactBytes
    )
      fail();
    modules.push({ path: "index.js", bytes: bytes.toString("base64") });
  }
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
/** Reject provider authority, including newly introduced Wrangler fields, by default. */
export function validateAstroOutput(config) {
  const descriptive = new Set([
    "configPath",
    "userConfigPath",
    "topLevelName",
    "name",
    "main",
    "compatibility_date",
    "compatibility_flags",
    "jsx_factory",
    "jsx_fragment",
    "rules",
    "assets",
    "dev",
    "no_bundle",
    "python_modules",
  ]);
  const empty = (value) => {
    if (Array.isArray(value)) return value.length === 0;
    return (
      value !== null &&
      typeof value === "object" &&
      Object.values(value).every(empty)
    );
  };
  for (const [key, value] of Object.entries(config)) {
    if (!descriptive.has(key) && !empty(value)) fail();
  }
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(config.compatibility_date) ||
    !Array.isArray(config.compatibility_flags) ||
    config.compatibility_flags.length !== 1 ||
    config.compatibility_flags[0] !== "nodejs_compat" ||
    JSON.stringify(config.assets) !==
      JSON.stringify({ directory: "../client", binding: "ASSETS" }) ||
    config.no_bundle !== true ||
    !Array.isArray(config.rules) ||
    config.rules.some(
      (rule) =>
        rule.type !== "ESModule" ||
        !Array.isArray(rule.globs) ||
        rule.globs.some((glob) => !["**/*.js", "**/*.mjs"].includes(glob)) ||
        Object.keys(rule).some((key) => !["type", "globs"].includes(key)),
    )
  )
    fail();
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
  const profile = materialize(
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
      "--ignore-scripts",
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
    buildArgv(profile),
    "/workspace/build",
    input.deadlineMs,
    input.maxOutputBytes,
    1000,
    input.offline,
    input.publicUrl,
  );
  buildStage = "collect";
  return {
    payload: collect("/workspace/build", input.limits, profile),
    migrations,
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    const result = await build(JSON.parse(readFileSync(0, "utf8")));
    process.stdout.write(JSON.stringify(result));
  } catch (error) {
    try {
      process.stderr.write(buildDiagnosticFrame(buildStage, error));
    } catch {
      // Evidence failure must never change the build outcome.
    }
    process.exitCode = 1;
  }
}

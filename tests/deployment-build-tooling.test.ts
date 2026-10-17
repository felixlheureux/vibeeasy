import { execFileSync, spawnSync } from "node:child_process";
import {
  cpSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DEFAULT_QUOTA_POLICY } from "@vibeeasy/config";
import { afterEach, expect, it } from "vitest";
import {
  BUILD_DIAGNOSTIC_TAIL_BYTES,
  buildArgv,
  buildDiagnosticFrame,
  buildProfile,
  collect,
  command,
  materialize,
  parseInput,
  readBuildMigrations,
  validateAstroConfig,
  validateAstroOutput,
} from "../apps/platform/build-tooling/runner.mts";
import { buildPayload } from "../apps/platform/src/deployments/build-artifact.js";

import { MIGRATION_LIMITS } from "../apps/platform/src/deployments/migration-bundle.js";
import {
  BUILD_DIAGNOSTIC_FRAME_BYTES,
  parseBuildDiagnostic,
} from "../apps/platform/src/sandbox/build-diagnostic.js";

const directories: string[] = [];
it("rejects malformed image tooling inputs before running package or build commands", () => {
  const directory = mkdtempSync(join(tmpdir(), "build-tooling-input-"));
  directories.push(directory);
  const artifact = join(directory, "artifact.json");
  writeFileSync(
    artifact,
    JSON.stringify({ files: { "pnpm-lock.yaml": "lock" } }),
  );
  const prefetch = spawnSync(
    process.execPath,
    [resolve("apps/platform/image-tooling/prefetch-app.mts"), artifact],
    { encoding: "utf8" },
  );
  expect(prefetch.status).not.toBe(0);
  expect(prefetch.stderr).toContain(
    "Retained template artifact is missing pnpm-workspace.yaml",
  );
  const build = spawnSync(
    process.execPath,
    [resolve("apps/platform/build-tooling/runner.mts")],
    {
      input: JSON.stringify({
        sha: "0".repeat(40),
        limits: { maxBuildFiles: "untrusted" },
      }),
      encoding: "utf8",
    },
  );
  expect(build.status).not.toBe(0);
  expect(build.stderr).toContain("build_source_rejected");
  expect(build.stdout).toBe("");
});
it("accepts the private build wire and rejects bad controls before build effects", () => {
  const valid = {
    sha: "a".repeat(40),
    publicUrl: "https://example.test",
    deadlineMs: 1,
    limits: {
      maxBuildFileBytes: 1,
      maxBuildArtifactBytes: 2,
      maxBuildFiles: 3,
    },
    migrationLimits: { count: 1, fileBytes: 2, totalBytes: 3 },
    databaseRequired: false,
    maxOutputBytes: 1,
    offline: true,
  };
  expect(parseInput({ ...valid, ignored: "wire-extension" })).toEqual(valid);
  for (const invalid of [
    { ...valid, sha: "bad" },
    { ...valid, deadlineMs: 0 },
    { ...valid, maxOutputBytes: Number.MAX_SAFE_INTEGER + 1 },
    { ...valid, limits: { ...valid.limits, maxBuildFiles: "3" } },
    { ...valid, migrationLimits: null },
    { ...valid, offline: null },
  ])
    expect(() => parseInput(invalid)).toThrow("build_runner_rejected");
});
it("bounds both tails and the worst-case JSON-escaped frame while draining every byte", async () => {
  const f = fixture();
  const error = await command(
    [
      process.execPath,
      "-e",
      "process.stdout.write(Buffer.alloc(20000,0));process.stderr.write(Buffer.alloc(20000,1));process.exitCode=9",
    ],
    f.root,
    Date.now() + 5000,
    100000,
  ).catch((error: unknown) => error);
  const frame = new TextEncoder().encode(
    buildDiagnosticFrame("compile", error),
  );
  expect(frame.length).toBeLessThanOrEqual(BUILD_DIAGNOSTIC_FRAME_BYTES);
  const diagnostic = parseBuildDiagnostic(frame);
  expect(diagnostic).toMatchObject({
    stdout_bytes: 20000,
    stderr_bytes: 20000,
    truncated: true,
    exit_code: 9,
  });
  expect(Buffer.byteLength(diagnostic?.stdout_tail ?? "")).toBe(8192);
  expect(Buffer.byteLength(diagnostic?.stderr_tail ?? "")).toBe(8192);
});
it("preserves actual command failure lines in a bounded stderr frame", async () => {
  const f = fixture();
  const error = await command(
    [
      process.execPath,
      "-e",
      "process.stdout.write('é'.repeat(10000)+'\\nstdout failure marker\\n');process.stderr.write('Cannot resolve module fixture\\n');process.exitCode=7",
    ],
    f.root,
    Date.now() + 5000,
    100000,
  ).catch((error: unknown) => error);
  const frame = new TextEncoder().encode(
    buildDiagnosticFrame("compile", error),
  );
  expect(frame.length).toBeLessThanOrEqual(BUILD_DIAGNOSTIC_FRAME_BYTES);
  const diagnostic = parseBuildDiagnostic(frame);
  expect(diagnostic).toMatchObject({
    stage: "compile",
    exit_code: 7,
    reason: "exit",
    truncated: true,
    stderr_tail: "Cannot resolve module fixture\n",
  });
  expect(diagnostic?.stdout_tail).toContain("stdout failure marker");
  expect(diagnostic?.stdout_tail).not.toContain("�");
  expect(Buffer.byteLength(diagnostic?.stdout_tail ?? "")).toBeLessThanOrEqual(
    BUILD_DIAGNOSTIC_TAIL_BYTES,
  );
});

it.each(["output_limit", "deadline", "empty"])(
  "retains %s failure evidence without changing command limits",
  async (kind) => {
    const f = fixture();
    const error = await command(
      [
        process.execPath,
        "-e",
        kind === "output_limit"
          ? "process.stderr.write('x'.repeat(100000));setInterval(()=>{},1)"
          : kind === "deadline"
            ? "process.stderr.write('blocked command');setInterval(()=>{},1)"
            : "process.exitCode=3",
      ],
      f.root,
      Date.now() + (kind === "deadline" ? 200 : 5000),
      kind === "output_limit" ? 10 : 1000,
    ).catch((error: unknown) => error);
    expect(error).toBeInstanceOf(Error);
    const diagnostic = parseBuildDiagnostic(
      new TextEncoder().encode(buildDiagnosticFrame("install", error)),
    );
    expect(diagnostic?.reason).toBe(kind === "empty" ? "exit" : kind);
    if (kind === "empty")
      expect(diagnostic).toMatchObject({
        exit_code: 3,
        stdout_tail: "",
        stderr_tail: "",
        truncated: false,
      });
    if (kind === "output_limit") expect(diagnostic?.truncated).toBe(true);
  },
);
afterEach(() => {
  for (const path of directories.splice(0))
    rmSync(path, { recursive: true, force: true });
});

it("builds exact Astro mixed static/on-demand source into the existing artifact", async () => {
  const f = fixture();
  const source = resolve("tests/fixtures/astro-cloudflare");
  for (const name of [
    "package.json",
    "pnpm-lock.yaml",
    "pnpm-workspace.yaml",
    "astro.config.mjs",
    "wrangler.json",
    "src",
  ])
    cpSync(join(source, name), join(f.root, name), { recursive: true });
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: f.root, encoding: "utf8" });
  git("add", ".");
  git(
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=f@example.invalid",
    "commit",
    "-m",
    "astro checkpoint",
  );
  writeFileSync(
    join(f.root, ".env.production"),
    "VIBEEASY_PUBLIC_URL=https://customer-override.invalid",
  );
  git("add", ".env.production");
  git(
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=f@example.invalid",
    "commit",
    "-m",
    "source env",
  );
  const exactSha = git("rev-parse", "HEAD").trim();
  const publicUrl = "https://prj-01arz3ndektsv4rrffq69g5fav.apps.example.com";
  const deadline = Date.now() + 20_000;
  const profile = materialize(f.root, f.target, exactSha, limits, deadline);
  expect(profile).toBe("astro-cloudflare-v1");
  expect(
    readFileSync(join(f.target, "src/pages/blog/[slug].astro"), "utf8"),
  ).toBe(readFileSync(join(source, "src/pages/blog/[slug].astro"), "utf8"));
  writeFileSync(join(f.root, "src/pages/index.astro"), "dirty later source");
  expect(readFileSync(join(f.target, "pnpm-lock.yaml"), "utf8")).toBe(
    readFileSync(join(source, "pnpm-lock.yaml"), "utf8"),
  );
  // Dependencies come from the pinned root installation, never from network at test time.
  symlinkSync(
    join(source, "node_modules"),
    join(f.target, "node_modules"),
    "dir",
  );
  const argv = buildArgv(profile, f.target);
  expect(argv.slice(0, 4)).toEqual([
    "/opt/pnpm/pnpm",
    "exec",
    "astro",
    "build",
  ]);
  execFileSync(
    process.execPath,
    [join(source, "node_modules/astro/bin/astro.mjs"), ...argv.slice(3)],
    {
      cwd: f.target,
      timeout: Math.max(1, deadline - Date.now()),
      maxBuffer: 1024 * 1024,
      env: {
        PATH: process.env.PATH,
        CI: "true",
        ASTRO_TELEMETRY_DISABLED: "1",
        WRANGLER_SEND_METRICS: "false",
        VIBEEASY_PUBLIC_URL: publicUrl,
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  const payload = buildPayload(collect(f.target, limits, profile), limits);
  expect(
    Buffer.from(
      payload.assets.find((file) => file.path === "blog/checkpoint/index.html")
        ?.bytes ?? "",
      "base64",
    ).toString(),
  ).toContain("Dynamic checkpoint route checkpoint");
  expect(
    Buffer.from(
      payload.assets.find((file) => file.path === "index.html")?.bytes ?? "",
      "base64",
    ).toString(),
  ).toContain("Checkpointed static page");
  const html = Buffer.from(
    payload.assets.find((file) => file.path === "index.html")?.bytes ?? "",
    "base64",
  ).toString();
  expect(html).toContain(`rel="canonical" href="${publicUrl}"`);
  expect(html).not.toContain("customer-override.invalid");
  expect(payload.modules.some((file) => file.path === "entry.mjs")).toBe(true);
  expect(
    payload.modules.some((file) =>
      Buffer.from(file.bytes, "base64").toString().includes("astro-health"),
    ),
  ).toBe(true);
  expect(payload.compatibilityFlags).toEqual(["nodejs_compat"]);
  // Serve the normalized module graph in the pinned workerd, without a provider call.
  const { Miniflare } = createRequire(
    resolve("node_modules/wrangler/package.json"),
  )("miniflare");
  const runtime = new Miniflare({
    workers: [
      {
        config: {
          name: "astro-fixture",
          compatibilityDate: payload.compatibilityDate,
          compatibilityFlags: payload.compatibilityFlags,
          manifest: {
            mainModule: "index.js",
            modules: Object.fromEntries(
              payload.modules.map((file) => [
                file.path,
                {
                  type: "esm",
                  contents: Buffer.from(file.bytes, "base64").toString(),
                },
              ]),
            ),
          },
        },
      },
    ],
  });
  try {
    const response = await runtime.dispatchFetch(
      "https://fixture.invalid/health",
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("astro-health");
  } finally {
    await runtime.dispose();
  }
  expect(() =>
    collect(f.target, { ...limits, maxBuildArtifactBytes: 1 }, profile),
  ).toThrow();
  const configPath = join(f.target, "dist/server/wrangler.json");
  const config = JSON.parse(readFileSync(configPath, "utf8"));
  for (const unsafe of [
    { d1_databases: [{ binding: "DB", database_id: "customer-selected" }] },
    { kv_namespaces: [{ binding: "SESSION" }] },
    { images: { binding: "IMAGES" } },
    { vars: { SECRET: "unexpected" } },
    { unknown_future_binding: "unexpected" },
    { assets: { directory: "../../source", binding: "ASSETS" } },
    { compatibility_flags: ["nodejs_compat", "unsafe_flag"] },
    { main: "other.mjs" },
  ]) {
    writeFileSync(configPath, JSON.stringify({ ...config, ...unsafe }));
    expect(() => collect(f.target, limits, profile)).toThrow();
  }
  writeFileSync(configPath, JSON.stringify(config));
  linkSync(
    join(f.target, "dist/server/entry.mjs"),
    join(f.target, "dist/server/alias.mjs"),
  );
  expect(() => collect(f.target, limits, profile)).toThrow();
}, 20_000);

it("rejects unsupported Astro dependencies, commands, adapters and output modes", () => {
  const root = resolve("tests/fixtures/astro-cloudflare");
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  expect(buildProfile(pkg, root, limits)).toBe("astro-cloudflare-v1");
  expect(buildArgv("vite-worker-v1")).toEqual([
    "/opt/pnpm/pnpm",
    "exec",
    "vite",
    "build",
  ]);
  for (const changes of [
    { scripts: { build: "astro build && arbitrary" } },
    { dependencies: { ...pkg.dependencies, astro: "^6.4.8" } },
    { dependencies: { ...pkg.dependencies, "@astrojs/cloudflare": undefined } },
    { dependencies: { ...pkg.dependencies, "@astrojs/node": "1.0.0" } },
  ])
    expect(() => buildProfile({ ...pkg, ...changes }, root, limits)).toThrow();
  for (const config of [
    {},
    { adapter: { name: "@astrojs/node" } },
    { adapter: { name: "@astrojs/cloudflare" }, output: "server" },
    { adapter: { name: "@astrojs/cloudflare" }, outDir: "../unsafe" },
    { adapter: { name: "@astrojs/cloudflare" }, build: { server: "other" } },
  ])
    expect(() => validateAstroConfig(config)).toThrow();
  expect(() => buildArgv("arbitrary")).toThrow();
  expect(() => validateAstroOutput({})).toThrow();
});
const limits = DEFAULT_QUOTA_POLICY.deployments;
function fixture() {
  const parent = mkdtempSync(join(tmpdir(), "deployment-build-"));
  directories.push(parent);
  const root = join(parent, "source"),
    target = join(parent, "build");
  mkdirSync(root);
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({
      packageManager: "pnpm@12.5.1",
      engines: { node: "24.x" },
      scripts: { build: "vite build" },
    }),
  );
  writeFileSync(join(root, "pnpm-lock.yaml"), "lockfileVersion: '9.0'");
  const git = (...args: string[]) =>
    execFileSync("git", args, {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  git("init", "-b", "vibeeasy/dev");
  git("add", ".");
  git(
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=f@example.invalid",
    "commit",
    "-m",
    "source",
  );
  return { root, target, sha: git("rev-parse", "HEAD").trim() };
}
it.each(["bracket", "rest", "shell", "backslash", "symlink", "hardlink"])(
  "materializes literal route names while preserving %s path/file policy",
  (kind) => {
    const f = fixture();
    const name =
      kind === "rest"
        ? "[...slug].astro"
        : kind === "shell"
          ? "[slug];bad.astro"
          : kind === "backslash"
            ? "[slug]\\bad.astro"
            : "[slug].astro";
    const file = join(f.root, name);
    if (kind === "symlink") symlinkSync("package.json", file);
    else writeFileSync(file, "checkpoint route");
    execFileSync("git", ["add", "."], { cwd: f.root });
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Fixture",
        "-c",
        "user.email=f@example.invalid",
        "commit",
        "-m",
        "route fixture",
      ],
      { cwd: f.root, stdio: "pipe" },
    );
    const sha = execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: f.root,
      encoding: "utf8",
    }).trim();
    if (kind === "hardlink") linkSync(file, join(f.root, "untracked-alias"));
    const run = () =>
      materialize(f.root, f.target, sha, limits, Date.now() + 5000);
    if (["bracket", "rest"].includes(kind)) {
      expect(run()).toBe("vite-worker-v1");
      expect(readFileSync(join(f.target, name), "utf8")).toBe(
        "checkpoint route",
      );
    } else expect(run).toThrow();
  },
);
it("materializes only exact committed bytes and excludes untracked secrets", () => {
  const f = fixture();
  writeFileSync(join(f.root, ".dev.vars"), "SECRET=not-a-build-input");
  materialize(f.root, f.target, f.sha, limits, Date.now() + 5000);
  expect(() =>
    execFileSync("cat", [join(f.target, ".dev.vars")], { stdio: "pipe" }),
  ).toThrow();
});
it.each(["changed", "symlink", "sha", "command", "lockfile"])(
  "rejects %s input before customer code",
  (kind) => {
    const f = fixture();
    if (kind === "changed") writeFileSync(join(f.root, "package.json"), "{}");
    if (kind === "symlink") {
      rmSync(join(f.root, "pnpm-lock.yaml"));
      symlinkSync("/etc/passwd", join(f.root, "pnpm-lock.yaml"));
    }
    if (kind === "command")
      writeFileSync(
        join(f.root, "package.json"),
        JSON.stringify({ scripts: { build: "arbitrary" } }),
      );
    if (kind === "lockfile") rmSync(join(f.root, "pnpm-lock.yaml"));
    expect(() =>
      materialize(
        f.root,
        f.target,
        kind === "sha" ? "0".repeat(40) : f.sha,
        limits,
        Date.now() + 5000,
      ),
    ).toThrow();
  },
);
it("bounds output and execution under one deadline without returning customer logs", async () => {
  const f = fixture();
  await expect(
    command(
      [process.execPath, "-e", "console.log('x'.repeat(4096))"],
      f.root,
      Date.now() + 5000,
      10,
    ),
  ).rejects.toThrow();
  await expect(
    command(
      [process.execPath, "-e", "setInterval(()=>{},1)"],
      f.root,
      Date.now() + 50,
      1024,
    ),
  ).rejects.toThrow();
});
it("collects modules/assets but rejects links, missing output and artifact bounds", () => {
  const f = fixture();
  const worker = join(f.root, "dist/worker"),
    assets = join(f.root, "dist/client");
  mkdirSync(worker, { recursive: true });
  mkdirSync(assets);
  writeFileSync(
    join(worker, "wrangler.json"),
    JSON.stringify({ main: "index.js", compatibility_date: "2026-09-18" }),
  );
  writeFileSync(join(worker, "index.js"), "export default {};");
  writeFileSync(
    join(worker, "[slug].js"),
    "export const route = 'literal brackets';",
  );
  writeFileSync(join(assets, "index.html"), "exact checkpoint");
  writeFileSync(join(assets, "[icon].svg"), "<svg/>");
  const result = buildPayload(collect(f.root, limits), limits);
  expect(result.assets.some((entry) => entry.path === "index.html")).toBe(true);
  expect(result.modules.some((entry) => entry.path === "[slug].js")).toBe(true);
  expect(result.assets.some((entry) => entry.path === "[icon].svg")).toBe(true);
  expect(() =>
    collect(f.root, { ...limits, maxBuildArtifactBytes: 1 }),
  ).toThrow();
  writeFileSync(
    join(worker, "wrangler.json"),
    JSON.stringify({
      main: "index.js",
      compatibility_date: "2026-09-18",
      compatibility_flags: [7],
    }),
  );
  expect(() => collect(f.root, limits)).toThrow();
  writeFileSync(
    join(worker, "wrangler.json"),
    JSON.stringify({
      main: "index.js",
      compatibility_date: "2026-09-18",
    }),
  );
  symlinkSync("/etc/passwd", join(assets, "leak"));
  expect(() => collect(f.root, limits)).toThrow();
});

it("source-only build accepts absent migrations while DB-backed input remains strict", () => {
  const f = fixture();
  const input = {
    sha: f.sha,
    migrationLimits: MIGRATION_LIMITS,
    deadlineMs: Date.now() + 5000,
  };
  expect(
    readBuildMigrations(f.root, { ...input, databaseRequired: false }),
  ).toEqual([]);
  expect(() =>
    readBuildMigrations(f.root, { ...input, databaseRequired: true }),
  ).toThrow();
});

it("projects only the trusted public coordinate into a real child process", async () => {
  const f = fixture();
  const publicUrl = "https://prj-01arz3ndektsv4rrffq69g5fav.apps.example.com";
  const secrets = [
    "CLOUDFLARE_API_TOKEN",
    "PRODUCTION_D1_API_TOKEN",
    "PRODUCTION_WFP_API_TOKEN",
    "DATABASE_URL",
    "SANDBOX_ACCESS_SECRET",
    "CLOUDFLARE_ACCOUNT_ID",
    "PREVIEW_URL",
  ];
  const previous = new Map(secrets.map((key) => [key, process.env[key]]));
  try {
    for (const key of secrets) process.env[key] = "must-not-forward";
    await command(
      [
        process.execPath,
        "-e",
        `require('fs').writeFileSync('environment.json', JSON.stringify(process.env))`,
      ],
      f.root,
      Date.now() + 5000,
      1024,
      undefined,
      false,
      publicUrl,
    );
    const received = JSON.parse(
      readFileSync(join(f.root, "environment.json"), "utf8"),
    );
    expect(received.VIBEEASY_PUBLIC_URL).toBe(publicUrl);
    for (const key of secrets) expect(received[key]).toBeUndefined();
    expect(
      Object.keys(received).filter((key) => key.startsWith("VIBEEASY_")),
    ).toEqual(["VIBEEASY_PUBLIC_URL"]);
  } finally {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

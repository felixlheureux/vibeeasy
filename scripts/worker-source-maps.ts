import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

type Run = (args: string[], env: Record<string, string>) => void;
const run: Run = (args, env) => {
  const result = spawnSync("corepack", ["pnpm", "exec", ...args], {
    env,
    stdio: "inherit",
  });
  if (result.status !== 0)
    throw new Error(`Worker artifact command failed: ${args[0]} ${args[1]}`);
};

/** Build once, inject/upload once, then deploy these very bytes with bundling/minification disabled. */
export function prepareWorkerSourceMaps(
  input: {
    configPath: string;
    release: string;
    wranglerEnv: Record<string, string>;
    uploadEnv: Record<string, string>;
  },
  execute: Run = run,
) {
  if (!/^[0-9a-f]{40}$/.test(input.release))
    throw new Error("Source maps require the exact Git release SHA");
  const directory = mkdtempSync(join(tmpdir(), "vibeeasy-worker-maps-"));
  const dispose = () => rmSync(directory, { recursive: true, force: true });
  try {
    const config = JSON.parse(readFileSync(input.configPath, "utf8"));
    if (config.vars?.VIBEEASY_RELEASE !== input.release)
      throw new Error("Worker/source-map release mismatch");
    execute(
      [
        "wrangler",
        "deploy",
        "--config",
        input.configPath,
        "--dry-run",
        "--outdir",
        directory,
        "--upload-source-maps",
      ],
      input.wranglerEnv,
    );
    const entrypoint = join(
      directory,
      basename(config.main).replace(/\.[cm]?ts$/, ".js"),
    );
    const maps = readdirSync(directory).filter((name) => name.endsWith(".map"));
    if (!maps.length || !maps.includes(`${basename(entrypoint)}.map`))
      throw new Error("Worker source map missing");
    execute(["sentry-cli", "sourcemaps", "inject", directory], input.uploadEnv);
    for (const name of maps) {
      const map = JSON.parse(readFileSync(join(directory, name), "utf8"));
      if (!/^[0-9a-f-]{36}$/.test(map.debug_id ?? map.debugId ?? ""))
        throw new Error("Source map debug ID missing");
    }
    const source = readFileSync(entrypoint, "utf8");
    if (!source.includes("_sentryDebugIds"))
      throw new Error("Worker debug ID injection missing");
    execute(
      [
        "sentry-cli",
        "sourcemaps",
        "upload",
        "--release",
        input.release,
        "--validate",
        directory,
      ],
      input.uploadEnv,
    );
    return { entrypoint, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}

export function exactWorkerDeployArgs(configPath: string, entrypoint: string) {
  return [
    "pnpm",
    "exec",
    "wrangler",
    "deploy",
    entrypoint,
    "--config",
    configPath,
    "--no-bundle",
    "--minify=false",
    "--upload-source-maps",
  ];
}

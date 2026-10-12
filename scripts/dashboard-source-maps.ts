import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";

/** Inject/upload the already built client bytes; publication must never rebuild after this. */
export function prepareDashboardSourceMaps(
  input: {
    directory: string;
    release: string;
    uploadEnv: Record<string, string>;
  },
  execute = (args: string[], env: Record<string, string>) => {
    const result = spawnSync("corepack", ["pnpm", "exec", ...args], {
      env,
      stdio: "inherit",
    });
    if (result.status !== 0)
      throw new Error("Dashboard source-map command failed");
  },
) {
  if (!/^[0-9a-f]{40}$/.test(input.release))
    throw new Error("Dashboard maps require exact Git release");
  const files: string[] = [];
  function visit(directory: string) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) visit(path);
      else if (entry.isFile()) files.push(path);
      else throw new Error("Unexpected dashboard artifact entry");
    }
  }
  visit(input.directory);
  const maps = files.filter((file) => file.endsWith(".js.map"));
  if (!maps.length) throw new Error("Dashboard source maps missing");
  try {
    execute(
      ["sentry-cli", "sourcemaps", "inject", input.directory],
      input.uploadEnv,
    );
    for (const path of maps) {
      const map = JSON.parse(readFileSync(path, "utf8"));
      if (
        !/^[0-9a-f-]{36}$/.test(map.debug_id ?? map.debugId ?? "") ||
        !readFileSync(path.slice(0, -4), "utf8").includes("_sentryDebugIds")
      )
        throw new Error("Dashboard debug ID missing");
    }
    execute(
      [
        "sentry-cli",
        "sourcemaps",
        "upload",
        "--release",
        input.release,
        "--validate",
        input.directory,
      ],
      input.uploadEnv,
    );
  } finally {
    // Failed uploads also cannot leave publicly servable maps; deployment fails closed.
    for (const path of files.filter((file) => file.endsWith(".map")))
      rmSync(path);
  }
}

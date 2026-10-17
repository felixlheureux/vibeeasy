import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { delimiter, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Resolve from this file so Turbo's package cwd cannot select a global pnpm.
const root = fileURLToPath(new URL("../", import.meta.url));
const args = process.argv.slice(2);
const forceFresh = args.includes("--force");
const completeCheck = args.includes("check:repo");
const typescript = JSON.parse(
  readFileSync(resolve(root, "node_modules/typescript/package.json"), "utf8"),
) as { version: string };
// Turbo hashes this actual runtime identity for the audited typecheck. Version
// declarations alone cannot distinguish two installed Node/TypeScript toolchains.
const cacheToolchain = [
  process.version,
  process.platform,
  process.arch,
  typescript.version,
].join("/");
const child = spawn(
  resolve(root, "node_modules/.bin/turbo"),
  [
    "run",
    ...args.filter((arg) => arg !== "--force"),
    ...(completeCheck && !args.some((arg) => arg.startsWith("--continue"))
      ? ["--continue=dependencies-successful"]
      : []),
    "--cache=local:rw",
  ],
  {
    cwd: root,
    stdio: "inherit",
    env: {
      ...process.env,
      VIBEEASY_CACHE_TOOLCHAIN: cacheToolchain,
      // Turbo's documented force environment variable reaches nested launchers.
      ...(forceFresh ? { TURBO_FORCE: "true" } : {}),
      PATH: `${resolve(root, "scripts/bin")}${delimiter}${process.env.PATH ?? ""}`,
    },
  },
);
const forwardInterrupt = () => child.kill("SIGINT");
const forwardTermination = () => child.kill("SIGTERM");
process.on("SIGINT", forwardInterrupt);
process.on("SIGTERM", forwardTermination);
child.on("error", (error) => {
  console.error(error);
  process.exitCode = 1;
});
child.on("exit", (code, signal) => {
  process.off("SIGINT", forwardInterrupt);
  process.off("SIGTERM", forwardTermination);
  if (signal) process.kill(process.pid, signal);
  else process.exitCode = code ?? 1;
});

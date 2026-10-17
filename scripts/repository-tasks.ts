import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { delimiter, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Resolve from this file so Turbo's package cwd cannot select a global pnpm.
const root = fileURLToPath(new URL("../", import.meta.url));
const args = process.argv.slice(2);
const forceFresh = args.includes("--force");
const completeCheck = args.includes("check:repo");
const installedVersion = (name: string) =>
  (
    JSON.parse(
      readFileSync(resolve(root, `node_modules/${name}/package.json`), "utf8"),
    ) as { version: string }
  ).version;
// Turbo hashes this runtime identity for the qualified typechecks and Node tests.
// Version declarations alone cannot distinguish installed toolchains.
const cacheToolchain = [
  process.version,
  process.platform,
  process.arch,
  installedVersion("typescript"),
  installedVersion("vitest"),
].join("/");
// Local validation never needs an ambient remote-cache endpoint or token.
const localEnv = { ...process.env };
for (const name of [
  "TURBO_API",
  "TURBO_TOKEN",
  "TURBO_TEAM",
  "TURBO_TEAMID",
  "TURBO_REMOTE_CACHE_SIGNATURE_KEY",
]) {
  delete localEnv[name];
}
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
      ...localEnv,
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

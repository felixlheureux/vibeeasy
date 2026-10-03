import { spawn } from "node:child_process";
import { delimiter, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Resolve from this file so Turbo's package cwd cannot select a global pnpm.
const root = fileURLToPath(new URL("../", import.meta.url));
const child = spawn(
  resolve(root, "node_modules/.bin/turbo"),
  ["run", ...process.argv.slice(2)],
  {
    cwd: root,
    stdio: "inherit",
    env: {
      ...process.env,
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

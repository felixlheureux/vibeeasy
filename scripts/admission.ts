#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { ensureDopplerEnvironment } from "@vibeeasy/config";
import { parseCliArgs, runCli } from "./admission/cli.js";

const rawArgs = process.argv.slice(2);

// Only attempt Doppler wrapping if an explicit valid environment is requested
// and DATABASE_URL is not already provided in the ambient shell.
try {
  const parsed = parseCliArgs(rawArgs);
  if (
    parsed.env &&
    ["development", "production", "test", "local"].includes(parsed.env) &&
    !process.env.DATABASE_URL
  ) {
    ensureDopplerEnvironment({
      environment: parsed.env as
        | "development"
        | "production"
        | "test"
        | "local",
      scriptPath: "scripts/admission.ts",
      nodeArgs: ["--import", "tsx"],
      args: rawArgs,
      preferOps: true,
    });
  }
} catch {
  // Parsing failures will be cleanly handled and reported with appropriate exit codes by runCli
}

// Development's direct database coordinate is OpenTofu-owned, not a second
// Doppler secret. Resolve it read-only and never inherit its captured output.
let databaseUrl = process.env.DATABASE_URL;
let parsed: ReturnType<typeof parseCliArgs> = {};
try {
  parsed = parseCliArgs(rawArgs);
} catch {
  /* runCli owns usage errors. */
}
if (
  parsed.env === "development" &&
  !databaseUrl &&
  ["issue", "inspect", "revoke"].includes(parsed.command ?? "")
) {
  const output = spawnSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "scripts/infra.ts",
      "output",
      "development",
      "-raw",
      "database_url",
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  );
  if (output.status !== 0 || !output.stdout.trim()) {
    console.error(
      "Configuration error: Cannot resolve the development admission database from OpenTofu output.",
    );
    process.exit(2);
  }
  databaseUrl = output.stdout.trim();
}
const code = await runCli(rawArgs, {
  env: { ...process.env, DATABASE_URL: databaseUrl },
});
process.exit(code);

#!/usr/bin/env node
import { ensureDopplerEnvironment } from "../config/load-node.js";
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
      environment: parsed.env as "development" | "production" | "test" | "local",
      scriptPath: "scripts/admission.ts",
      args: rawArgs,
      preferOps: true,
    });
  }
} catch {
  // Parsing failures will be cleanly handled and reported with appropriate exit codes by runCli
}

const code = await runCli(rawArgs);
process.exit(code);

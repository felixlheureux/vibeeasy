#!/usr/bin/env node
import { ensureDopplerEnvironment } from "@vibeeasy/config";
import { parseCliArgs, runCli } from "./diagnose/cli.js";

const rawArgs = process.argv.slice(2);

// Remote diagnostics is an operator workflow. Match other operator tooling by
// resolving the requested environment through the canonical Doppler ops config
// before runCli reads CLOUDFLARE_API_TOKEN. Local --file diagnostics remain
// credential-free and must not invoke Doppler.
try {
  const parsed = parseCliArgs(rawArgs);
  if (
    !parsed.file &&
    !parsed.help &&
    parsed.id &&
    !process.env.CLOUDFLARE_API_TOKEN
  ) {
    const environment = (parsed.env ?? "development") as
      | "development"
      | "production"
      | "test"
      | "local";
    ensureDopplerEnvironment({
      environment,
      scriptPath: "scripts/diagnose.ts",
      nodeArgs: ["--import", "tsx"],
      args: rawArgs,
      preferOps: true,
    });
  }
} catch {
  // runCli owns usage/configuration errors and renders them consistently.
}

const code = await runCli(rawArgs);
process.exit(code);

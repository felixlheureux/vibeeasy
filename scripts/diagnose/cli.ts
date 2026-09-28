import { getEnvironmentConfig } from "@vibeeasy/config";
import { CloudflareDiagnosticAdapter } from "./cloudflare-adapter.js";
import { LocalDiagnosticAdapter } from "./local-adapter.js";
import { parseLookup } from "./model.js";
import { renderJsonReport, renderPlainReport } from "./render.js";
import type {
  DiagnosticLookup,
  DiagnosticLookupKind,
  DiagnosticQueryAdapter,
} from "./types.js";

export interface CliOptions {
  id?: string;
  kind?: DiagnosticLookupKind;
  env?: string;
  json?: boolean;
  since?: string;
  file?: string;
  limit?: number;
  help?: boolean;
}

export interface RemoteDiagnosticTarget {
  accountId: string;
  apiToken?: string;
  serviceName: string;
}

/**
 * Resolve the remote diagnostic target from the selected VibeEasy environment.
 *
 * The Cloudflare account ID is a provider coordinate owned by environment config,
 * not a credential. In particular, do not let an ambient
 * CLOUDFLARE_ACCOUNT_ID silently redirect `diagnose --env development` to a
 * different account. Only the API token comes from the operator environment.
 */
export function resolveRemoteDiagnosticTarget(
  envName: string,
  processEnv: Record<string, string | undefined>,
): RemoteDiagnosticTarget {
  const envConfig = getEnvironmentConfig(envName);
  return {
    accountId: envConfig.cloudflareAccountId,
    apiToken: processEnv.CLOUDFLARE_API_TOKEN,
    serviceName: envConfig.platformServiceName,
  };
}

export function parseDuration(val: string): number {
  const match = val.trim().match(/^(\d+)([smhd])?$/i);
  const rawNum = match?.[1];
  if (!match || !rawNum) {
    throw new Error(
      `Invalid duration "${val}". Expected format like "30m", "1h", "24h", or "7d".`,
    );
  }
  const num = parseInt(rawNum, 10);
  const unit = (match[2] ?? "m").toLowerCase();
  let ms = num * 60 * 1000;
  if (unit === "s") ms = num * 1000;
  else if (unit === "m") ms = num * 60 * 1000;
  else if (unit === "h") ms = num * 60 * 60 * 1000;
  else if (unit === "d") ms = num * 24 * 60 * 60 * 1000;

  const MIN_MS = 60 * 1000; // 1 min
  const MAX_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
  if (ms < MIN_MS || ms > MAX_MS) {
    throw new Error(
      `Duration must be between 1 minute and 7 days. Received ${val}.`,
    );
  }
  return ms;
}

export function parseCliArgs(args: string[]): CliOptions {
  const options: CliOptions = {};
  const positional: string[] = [];

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (!arg) continue;
    if (arg === "-h" || arg === "--help") {
      options.help = true;
    } else if (arg === "--json") {
      options.json = true;
    } else if (arg === "--env" && i + 1 < args.length) {
      options.env = args[++i];
    } else if (arg === "--since" && i + 1 < args.length) {
      options.since = args[++i];
    } else if (arg === "--file" && i + 1 < args.length) {
      options.file = args[++i];
    } else if ((arg === "--kind" || arg === "--type") && i + 1 < args.length) {
      const k = args[++i];
      if (k === "error_id" || k === "operation_id") {
        options.kind = k;
      } else {
        throw new Error(
          `Invalid --kind "${k}". Expected "error_id" or "operation_id".`,
        );
      }
    } else if (arg === "--limit" && i + 1 < args.length) {
      const limitVal = args[++i];
      const parsedLimit = limitVal ? parseInt(limitVal, 10) : Number.NaN;
      if (Number.isNaN(parsedLimit) || parsedLimit <= 0) {
        throw new Error("Invalid --limit. Expected a positive integer.");
      }
      options.limit = Math.min(parsedLimit, 200);
    } else if (!arg.startsWith("-")) {
      positional.push(arg);
    } else {
      throw new Error(`Unknown option: "${arg}". Use --help for usage.`);
    }
  }

  if (positional.length > 0) {
    options.id = positional[0];
  }

  return options;
}

export function printHelp(): void {
  console.log(`
VibeEasy Diagnostic CLI — Retrieve correlated timeline for an error or operation

Usage:
  corepack pnpm diagnose <error_id|operation_id> [options]

Options:
  --env <name>       Environment to query: development, production, local (default: development)
  --since <duration> Time window to search: e.g. 30m, 1h, 24h, 7d (default: 1h)
  --file <path>      Query a local log capture file (.json or .jsonl) instead of remote
  --kind <kind>      Explicitly specify identifier type: error_id or operation_id
  --limit <number>   Maximum number of events to return (default: 100, max: 200)
  --json             Render machine-readable JSON output
  -h, --help         Show this help message

Examples:
  corepack pnpm diagnose err_0192458a...
  corepack pnpm diagnose 60dd186c-54a0-4ff6-8c44-3d9a6914619b
  corepack pnpm diagnose op_0192458a... --env production --since 2h
  corepack pnpm diagnose err_123 --file ./logs/dev.jsonl --json
`);
}

export async function runCli(
  args: string[],
  options?: {
    env?: Record<string, string | undefined>;
    adapterOverride?: DiagnosticQueryAdapter;
    stdout?: (msg: string) => void;
    stderr?: (msg: string) => void;
  },
): Promise<number> {
  const stdout = options?.stdout ?? console.log;
  const stderr = options?.stderr ?? console.error;
  const processEnv = options?.env ?? process.env;

  let cliOpts: CliOptions;
  try {
    cliOpts = parseCliArgs(args);
  } catch (err) {
    stderr(`Usage error: ${(err as Error).message}`);
    return 1;
  }

  if (cliOpts.help) {
    printHelp();
    return 0;
  }

  if (!cliOpts.id) {
    stderr(
      "Usage error: Missing lookup identifier. Specify an error_id or operation_id. Use --help for options.",
    );
    return 1;
  }

  let lookup: DiagnosticLookup;
  try {
    lookup = parseLookup(cliOpts.id, { kind: cliOpts.kind });
  } catch (err) {
    stderr(`Usage error: ${(err as Error).message}`);
    return 1;
  }

  let sinceMs: number | undefined;
  if (cliOpts.since) {
    try {
      sinceMs = parseDuration(cliOpts.since);
    } catch (err) {
      stderr(`Usage error: ${(err as Error).message}`);
      return 1;
    }
  }

  let adapter: DiagnosticQueryAdapter;
  if (options?.adapterOverride) {
    adapter = options.adapterOverride;
  } else if (cliOpts.file) {
    adapter = new LocalDiagnosticAdapter({ filePath: cliOpts.file });
  } else {
    const envName = cliOpts.env ?? "development";
    let target: RemoteDiagnosticTarget;
    try {
      target = resolveRemoteDiagnosticTarget(envName, processEnv);
    } catch (err) {
      stderr(`Configuration error: ${(err as Error).message}`);
      return 1;
    }

    if (!target.apiToken?.trim()) {
      stderr(
        `Configuration error: CLOUDFLARE_API_TOKEN environment variable is not set. To query remote telemetry for ${envName}, set CLOUDFLARE_API_TOKEN (or pass --file <path> to query a local log capture).`,
      );
      return 1;
    }

    try {
      adapter = new CloudflareDiagnosticAdapter({
        accountId: target.accountId,
        apiToken: target.apiToken,
        serviceName: target.serviceName,
      });
    } catch (err) {
      stderr(`Configuration error: ${(err as Error).message}`);
      return 1;
    }
  }

  try {
    const result = await adapter.query(lookup, {
      sinceMs,
      limit: cliOpts.limit,
    });

    if (cliOpts.json) {
      stdout(renderJsonReport(result, lookup));
    } else {
      stdout(renderPlainReport(result, lookup));
    }

    return 0;
  } catch (err) {
    if (cliOpts.json) {
      stdout(
        JSON.stringify(
          {
            error: (err as Error).message,
            lookup,
          },
          null,
          2,
        ),
      );
    } else {
      stderr(`Query error: ${(err as Error).message}`);
    }
    return 1;
  }
}

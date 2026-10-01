import { chmodSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { resolve } from "node:path";
import type { DashboardDevelopmentProfile } from "@vibeeasy/config";

export const ROOT = resolve(import.meta.dirname, "..");
export const LOG_ROOT = resolve(ROOT, ".dev-logs");
export const SERVICES = {
  dashboard: { label: "[DASH]", color: "35", profiles: ["local", "cloud"] },
  api: { label: "[API]", color: "36", profiles: ["local"] },
  auth: { label: "[AUTH]", color: "32", profiles: ["local"] },
  db: { label: "[DB]", color: "33", profiles: ["local"] },
} as const;
export type ServiceId = keyof typeof SERVICES;
export function displayLabel(
  id: ServiceId,
  stream: NodeJS.WriteStream,
  plain = false,
): string {
  const { label, color } = SERVICES[id];
  return !plain && stream.isTTY && !process.env.NO_COLOR
    ? `\x1b[${color}m${label}\x1b[0m`
    : label;
}
export const LOG_POLICY = {
  defaultTail: 40,
  maxTail: 500,
  maxLineBytes: 16 * 1024,
  maxFileBytes: 8 * 1024 * 1024,
  retainedRuns: 5,
} as const;

export function serviceId(input: string): ServiceId {
  const name =
    input === "web" ? "dashboard" : input === "postgres" ? "db" : input;
  if (name in SERVICES) return name as ServiceId;
  throw new Error(`Unknown service ${input}; choose dashboard, api, auth, db`);
}

export function serviceSelection(
  value: string | undefined,
  profile: DashboardDevelopmentProfile,
): Set<ServiceId> {
  const allowed = Object.keys(SERVICES).filter((name) =>
    SERVICES[name as ServiceId].profiles.includes(profile as never),
  ) as ServiceId[];
  if (!value) return new Set(allowed);
  const names = value.split(",");
  if (names.some((name) => !name))
    throw new Error("Service list must be comma-separated names");
  const selected = new Set(names.map(serviceId));
  for (const name of selected)
    if (!allowed.includes(name))
      throw new Error(
        `${name} is unavailable in ${profile} mode; use pnpm diagnose for remote services`,
      );
  return selected;
}

export function parseTailOptions(args: string[]): {
  tail: number;
  follow: boolean;
  plain: boolean;
} {
  let tail: number = LOG_POLICY.defaultTail;
  let follow = true;
  let plain = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--tail") {
      const value = args[++i];
      if (
        !value ||
        !/^[1-9]\d*$/.test(value) ||
        Number(value) > LOG_POLICY.maxTail
      )
        throw new Error(`--tail must be 1–${LOG_POLICY.maxTail}`);
      tail = Number(value);
    } else if (arg === "--no-follow") follow = false;
    else if (arg === "--plain") plain = true;
    else throw new Error(`Unknown option ${arg}`);
  }
  return { tail, follow, plain };
}

export function createRun(profile: DashboardDevelopmentProfile): string {
  const directory = resolve(LOG_ROOT, profile);
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  chmodSync(LOG_ROOT, 0o700);
  chmodSync(directory, 0o700);
  const run = resolve(
    directory,
    `${new Date().toISOString().replaceAll(":", "-")}-${process.pid}`,
  );
  mkdirSync(run, { mode: 0o700 });
  const old = readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => resolve(directory, entry.name))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  // Retention is applied only to completed runs. A live process owns its directory.
  for (const path of old.slice(LOG_POLICY.retainedRuns)) {
    const match = /-(\d+)$/.exec(path);
    if (match) {
      try {
        process.kill(Number(match[1]), 0);
        continue;
      } catch {
        /* no live owner */
      }
    }
    rmSync(path, { recursive: true, force: true });
    console.error(`Rotated old local log run: ${path}`);
  }
  return run;
}

export function newestRun(
  profile: DashboardDevelopmentProfile,
): string | undefined {
  const directory = resolve(LOG_ROOT, profile);
  try {
    return readdirSync(directory, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => resolve(directory, entry.name))
      .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
  } catch {
    return undefined;
  }
}

export function runIsActive(run: string): boolean {
  const match = /-(\d+)$/.exec(run);
  if (!match) return false;
  try {
    process.kill(Number(match[1]), 0);
    return true;
  } catch {
    return false;
  }
}

export function cleanTerminal(text: string): string {
  // ANSI controls must be matched explicitly before writing private plain logs.
  // biome-ignore lint/suspicious/noControlCharactersInRegex: ESC and BEL are intentional terminal controls.
  const ansi = /\x1b(?:\[[0-?]*[ -/]*[@-~]|\][^\x07]*(?:\x07|\x1b\\))/g;
  // biome-ignore lint/suspicious/noControlCharactersInRegex: strip non-printing terminal controls.
  const controls = /[\x00-\x08\x0b-\x1f\x7f]/g;
  return text.replace(ansi, "").replace(controls, "");
}

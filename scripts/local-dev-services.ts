import { mkdirSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import type { DashboardDevelopmentProfile } from "@vibeeasy/config";

export const ROOT = resolve(import.meta.dirname, "..");
export const LOG_ROOT = resolve(ROOT, ".dev-logs");
export const SERVICES = {
  dashboard: { label: "[DASH]", profiles: ["local", "cloud"] },
  api: { label: "[API]", profiles: ["local"] },
  auth: { label: "[AUTH]", profiles: ["local"] },
  db: { label: "[DB]", profiles: ["local"] },
} as const;
export type ServiceId = keyof typeof SERVICES;
export const LOG_POLICY = {
  defaultTail: 40,
  maxTail: 500,
  maxLineBytes: 16 * 1024,
  maxFileBytes: 8 * 1024 * 1024,
  retainedRuns: 5,
} as const;

export function serviceId(input: string): ServiceId {
  const name = input === "web" ? "dashboard" : input === "postgres" ? "db" : input;
  if (name in SERVICES) return name as ServiceId;
  throw new Error(`Unknown service ${input}; choose dashboard, api, auth, db`);
}

export function serviceSelection(value: string | undefined, profile: DashboardDevelopmentProfile): Set<ServiceId> {
  const allowed = Object.keys(SERVICES).filter((name) => SERVICES[name as ServiceId].profiles.includes(profile as never)) as ServiceId[];
  if (!value) return new Set(allowed);
  const names = value.split(",");
  if (names.some((name) => !name)) throw new Error("Service list must be comma-separated names");
  const selected = new Set(names.map(serviceId));
  for (const name of selected) if (!allowed.includes(name)) throw new Error(`${name} is unavailable in ${profile} mode; use pnpm diagnose for remote services`);
  return selected;
}

export function parseTailOptions(args: string[]): { tail: number; follow: boolean; plain: boolean } {
  let tail: number = LOG_POLICY.defaultTail;
  let follow = true;
  let plain = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--tail") {
      const value = args[++i];
      if (!value || !/^[1-9]\d*$/.test(value) || Number(value) > LOG_POLICY.maxTail) throw new Error(`--tail must be 1–${LOG_POLICY.maxTail}`);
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
  const run = resolve(directory, `${new Date().toISOString().replaceAll(":", "-")}-${process.pid}`);
  mkdirSync(run, { mode: 0o700 });
  const old = readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory()).map((entry) => resolve(directory, entry.name))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  // Retention is applied only to completed runs. A live process owns its directory.
  for (const path of old.slice(LOG_POLICY.retainedRuns)) {
    const match = /-(\d+)$/.exec(path);
    if (match) {
      try { process.kill(Number(match[1]), 0); continue; } catch { /* no live owner */ }
    }
    // Deletion is intentionally left to explicit developer cleanup if ownership is uncertain.
    console.error(`Old local log run retained for manual cleanup: ${path}`);
  }
  return run;
}

export function newestRun(profile: DashboardDevelopmentProfile): string | undefined {
  const directory = resolve(LOG_ROOT, profile);
  try {
    return readdirSync(directory, { withFileTypes: true }).filter((entry) => entry.isDirectory())
      .map((entry) => resolve(directory, entry.name)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
  } catch { return undefined; }
}

export function cleanTerminal(text: string): string {
  return text.replace(/\x1b(?:\[[0-?]*[ -/]*[@-~]|\][^\x07]*(?:\x07|\x1b\\))/g, "").replace(/[\x00-\x08\x0b-\x1f\x7f]/g, "");
}

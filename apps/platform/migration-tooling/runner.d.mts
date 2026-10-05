import type { MigrationFile } from "../src/deployments/migration-bundle.js";
export function validateCompatibility(files: readonly MigrationFile[]): void;
export function readBundle(
  root: string,
  sha: string,
  limits: { count: number; fileBytes: number; totalBytes: number },
  deadlineMs: number,
): MigrationFile[];
export function runOfficialCf(
  cli: string,
  credentials: { accountId: string; apiToken: string },
  databaseId: string,
  args: (directory: string) => string[],
  deadlineMs: number,
): unknown;
export function applyMigrations(
  cli: string,
  credentials: { accountId: string; apiToken: string },
  databaseId: string,
  files: readonly MigrationFile[],
  deadlineMs: number,
): void;
export function inspectLedger(
  cli: string,
  credentials: { accountId: string; apiToken: string },
  databaseId: string,
  limit: number,
  deadlineMs: number,
): string[];

import {
  type Database,
  type DatabaseBindingInput,
  withConnectedDatabase,
} from "@vibeeasy/db";

import type { Env } from "./env.js";
import { enrichError } from "./errors.js";
import { requestTelemetry } from "./observability.js";

export type DatabaseScope = <T>(
  action: (db: Database) => Promise<T>,
) => Promise<T>;

/** One connected client per action; the action settles before its client closes. */
export function createDatabaseScope(
  input: DatabaseBindingInput,
  reportCompletedCleanup: (cause: unknown) => void = (cause) =>
    requestTelemetry(input as Env).capture(cause),
): DatabaseScope {
  return (action) =>
    withConnectedDatabase(input, action, (cleanup) =>
      reportCompletedCleanup(
        enrichError(cleanup, {
          phase: "database_cleanup",
          provider_operation: "database_cleanup",
        }),
      ),
    );
}

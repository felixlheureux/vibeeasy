import {
  createDb,
  type Database,
  type DatabaseBindingInput,
} from "@vibeeasy/db";

import { enrichError } from "./errors.js";

export type DatabaseScope = <T>(
  action: (db: Database) => Promise<T>,
) => Promise<T>;

/** One independent client per scope; no transaction spans application/provider work. */
export function createDatabaseScope(
  input: DatabaseBindingInput,
  reportCompletedCleanup?: (cause: unknown) => void,
): DatabaseScope {
  return async <T>(action: (db: Database) => Promise<T>): Promise<T> => {
    const db = createDb(input);
    let result!: T;
    let primary: unknown;
    let failed = false;
    try {
      result = await action(db);
    } catch (cause) {
      failed = true;
      primary = cause;
    }
    try {
      await db.$client.end();
    } catch (cleanup) {
      enrichError(cleanup, {
        phase: "database_cleanup",
        provider_operation: "database_cleanup",
      });
      if (failed)
        throw new AggregateError(
          [primary, cleanup],
          "database_cleanup_failed",
          { cause: primary },
        );
      if (reportCompletedCleanup) {
        try {
          reportCompletedCleanup(cleanup);
        } catch {
          /* Delivery cannot replace a completed request action. */
        }
        return result;
      }
      throw cleanup;
    }
    if (failed) throw primary;
    return result;
  };
}

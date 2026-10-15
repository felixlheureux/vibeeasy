import { type ConnectedDatabase, withConnectedDatabase } from "@vibeeasy/db";
import type { Env } from "./env.js";
import {
  type AuthFailureCapture,
  createAuthFailureCapture,
} from "./failure-capture.js";

/** Keep framework-consumed failures in the invocation that owns the connection. */
export async function withAuthDatabase<T>(
  env: Env,
  capture: AuthFailureCapture | undefined,
  action: (db: ConnectedDatabase, report: AuthFailureCapture) => Promise<T>,
): Promise<T> {
  const owner = capture ?? createAuthFailureCapture(env);
  const failures: Parameters<AuthFailureCapture>[] = [];
  let cleanup: unknown;
  let cleanupFailed = false;
  let result!: T;
  let primary: unknown;
  let failed = false;
  try {
    result = await withConnectedDatabase(
      env,
      (db) =>
        action(db, (...args) => {
          if (!failures.some(([error]) => error === args[0]))
            failures.push(args);
        }),
      (error) => {
        cleanupFailed = true;
        cleanup = error;
      },
    );
  } catch (error) {
    failed = true;
    primary = error;
  }

  if (failures.length || cleanupFailed) {
    const causes = failures.map(([error]) => error);
    if (failed && !causes.includes(primary)) causes.push(primary);
    if (cleanupFailed) {
      causes.push(
        new Error("Auth database cleanup failed after completed action", {
          cause: cleanup,
        }),
      );
    }
    const combined =
      causes.length === 1
        ? causes[0]
        : new AggregateError(
            causes,
            "Auth request action and database cleanup evidence",
            {
              cause: failed ? primary : causes[0],
            },
          );
    try {
      owner(
        combined,
        failures[0]?.[1] ?? { phase: "database_cleanup" },
        failures.flatMap((entry) => entry[2] ?? []),
      );
    } catch {
      // Observation failure cannot rewrite the action or completed response.
    }
  }
  if (failed) throw primary;
  return result;
}

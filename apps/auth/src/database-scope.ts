import { createDb, type Database } from "@vibeeasy/db";
import type { Env } from "./env.js";
import {
  type AuthFailureCapture,
  createAuthFailureCapture,
} from "./failure-capture.js";

/** Request-owned client. Capture framework-consumed evidence after its close settles. */
export async function withAuthDatabase<T>(
  env: Env,
  capture: AuthFailureCapture | undefined,
  action: (db: Database, report: AuthFailureCapture) => Promise<T>,
): Promise<T> {
  const owner = capture ?? createAuthFailureCapture(env);
  const db = createDb(env);
  const failures: Parameters<AuthFailureCapture>[] = [];
  let result!: T,
    primary: unknown,
    failed = false;
  try {
    result = await action(db, (...args) => {
      if (!failures.some(([error]) => error === args[0])) failures.push(args);
    });
  } catch (cause) {
    failed = true;
    primary = cause;
  }
  let cleanup: Error | undefined;
  try {
    await db.$client.end();
  } catch (cause) {
    cleanup = new Error(
      !failed && !failures.length
        ? "Auth database cleanup failed after completed action"
        : "Auth database cleanup failed",
      { cause },
    );
  }

  const causes = failures.map(([cause]) => cause);
  if (failed && !causes.includes(primary)) causes.push(primary);
  if (cleanup) causes.push(cleanup);
  const combined =
    causes.length <= 1
      ? causes[0]
      : new AggregateError(
          causes,
          "Auth request action and database cleanup evidence",
          { cause: failed ? primary : causes[0] },
        );
  if (failed) primary = combined;
  if (failures.length) {
    try {
      owner(
        combined,
        failures[0]?.[1] ?? { phase: "auth.http" },
        failures.flatMap((entry) => entry[2] ?? []),
      );
    } catch {
      /* Preserve original action/response even if diagnostic delivery fails. */
    }
  } else if (!failed && cleanup) {
    try {
      owner(cleanup, { phase: "database_cleanup" });
    } catch {
      /* Completed identity/cookie/redirect state remains truthful. */
    }
  }
  if (failed) throw primary;
  return result;
}

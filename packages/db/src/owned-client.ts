import { drizzle } from "drizzle-orm/node-postgres";
import { Client } from "pg";
import {
  type DatabaseBindingInput,
  resolveConnectionString,
} from "./client.js";
import * as schema from "./schema/index.js";

export type ConnectedDatabase = ReturnType<
  typeof drizzle<typeof schema, Client>
>;

export interface ConnectedDatabaseHandle {
  db: ConnectedDatabase;
  /** Idempotent for this handle. A closed client cannot be reused. */
  close(): Promise<void>;
}

function withCleanupFailure(
  primary: unknown,
  cleanup: unknown,
): AggregateError {
  return new AggregateError(
    [primary, cleanup],
    "Database action and connection cleanup failed",
    { cause: primary },
  );
}

/** Open one ordinary pg client before handing it to the pinned Drizzle adapter. */
export async function createConnectedDatabase(
  input: DatabaseBindingInput,
  createClient: (connectionString: string) => Client = (connectionString) =>
    new Client({ connectionString }),
): Promise<ConnectedDatabaseHandle> {
  const client = createClient(resolveConnectionString(input));
  let db: ConnectedDatabase;
  try {
    await client.connect();
    db = drizzle(client, { schema });
  } catch (primary) {
    try {
      await client.end();
    } catch (cleanup) {
      throw withCleanupFailure(primary, cleanup);
    }
    throw primary;
  }

  let closePromise: Promise<void> | undefined;
  return {
    db,
    close: () => (closePromise ??= client.end()),
  };
}

/** One independent connection per action. The caller owns the cleanup evidence sink. */
export async function withConnectedDatabase<T>(
  input: DatabaseBindingInput,
  action: (db: ConnectedDatabase) => Promise<T>,
  reportCompletedCleanup: (cleanup: unknown) => void,
  createClient?: (connectionString: string) => Client,
): Promise<T> {
  const handle = await createConnectedDatabase(input, createClient);
  let result!: T;
  let primary: unknown;
  let failed = false;
  try {
    result = await action(handle.db);
  } catch (cause) {
    primary = cause;
    failed = true;
  }
  try {
    await handle.close();
  } catch (cleanup) {
    if (failed) throw withCleanupFailure(primary, cleanup);
    try {
      reportCompletedCleanup(cleanup);
    } catch {
      // A failed diagnostic sink cannot change the completed business result.
    }
    return result;
  }
  if (failed) throw primary;
  return result;
}

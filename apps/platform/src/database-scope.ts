import {
  createDb,
  type Database,
  type DatabaseBindingInput,
} from "@vibeeasy/db";

export type DatabaseScope = <T>(
  action: (db: Database) => Promise<T>,
) => Promise<T>;

/** One independent client per scope; no transaction spans application/provider work. */
export function createDatabaseScope(
  input: DatabaseBindingInput,
): DatabaseScope {
  return async (action) => {
    const db = createDb(input);
    try {
      return await action(db);
    } finally {
      await db.$client.end();
    }
  };
}

import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema/index.js";

export interface HyperdriveBinding {
  connectionString: string;
}

export function createDb(env: { HYPERDRIVE: HyperdriveBinding }) {
  const pool = new Pool({
    connectionString: env.HYPERDRIVE.connectionString,
    max: 1,
  });
  return drizzle(pool, { schema });
}

export type Database = ReturnType<typeof createDb>;

import type { drizzle } from "drizzle-orm/node-postgres";
import type { Client } from "pg";
import type * as schema from "./schema/index.js";

export interface HyperdriveBinding {
  connectionString: string;
}

export type DatabaseBindingInput =
  | { HYPERDRIVE: HyperdriveBinding }
  | HyperdriveBinding
  | string;

export function resolveConnectionString(input: DatabaseBindingInput): string {
  if (typeof input === "string") return input;
  if ("HYPERDRIVE" in input) return input.HYPERDRIVE.connectionString;
  return input.connectionString;
}

export type Database = ReturnType<typeof drizzle<typeof schema, Client>>;

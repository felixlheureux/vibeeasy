import { fileURLToPath, URL } from "node:url";
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from "@testcontainers/postgresql";
import { createDb } from "@vibeeasy/db";
import { migrate } from "drizzle-orm/node-postgres/migrator";

declare module "vitest" {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

export default async function setup(context: {
  provide: (key: "databaseUrl", value: string) => void;
}) {
  let container: StartedPostgreSqlContainer;
  try {
    container = await new PostgreSqlContainer("postgres:18-alpine").start();
  } catch (error) {
    throw new Error(
      "PostgreSQL integration tests require a running Docker or Testcontainers-supported container runtime.",
      { cause: error },
    );
  }

  try {
    const databaseUrl = container.getConnectionUri();
    const db = createDb({ HYPERDRIVE: { connectionString: databaseUrl } });
    try {
      await migrate(db, {
        migrationsFolder: fileURLToPath(
          new URL("../../../../../packages/db/migrations", import.meta.url),
        ),
      });
    } finally {
      await db.$client.end();
    }
    context.provide("databaseUrl", databaseUrl);
  } catch (error) {
    await container.stop();
    throw error;
  }

  return async () => {
    await container.stop();
  };
}

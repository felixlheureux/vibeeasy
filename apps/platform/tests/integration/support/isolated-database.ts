import { fileURLToPath, URL } from "node:url";
import { newUuidV7 } from "@vibeeasy/contracts";
import { createConnectedDatabase } from "@vibeeasy/db";
import { migrate } from "drizzle-orm/node-postgres/migrator";

// Trigger DDL locks the whole relation, even when its WHEN clause targets only
// one fixture's rows. Suites with DDL + held write barriers need separate tables,
// while their own competing connections must continue sharing real DB state.
export async function createIsolatedDatabase(
  containerDatabaseUrl: string,
  migrationsFolder = fileURLToPath(
    new URL("../../../../../packages/db/migrations", import.meta.url),
  ),
) {
  const name = `fixture_${newUuidV7().replaceAll("-", "")}`;
  const adminHandle = await createConnectedDatabase(containerDatabaseUrl);
  const admin = adminHandle.db;
  const url = new URL(containerDatabaseUrl);
  url.pathname = `/${name}`;
  const databaseUrl = url.toString();
  let created = false;

  async function dispose() {
    try {
      if (created) {
        // Callers close all owned connections first. Do not FORCE away leaks.
        await admin.$client.query(`drop database ${name}`);
        created = false;
      }
    } finally {
      await adminHandle.close();
    }
  }

  try {
    // Only a generated safe identifier is interpolated; never a caller selector.
    await admin.$client.query(`create database ${name} template template0`);
    created = true;
    const dbHandle = await createConnectedDatabase(databaseUrl);
    const db = dbHandle.db;
    try {
      await migrate(db, {
        migrationsFolder,
      });
    } finally {
      await dbHandle.close();
    }
    return { databaseUrl, dispose };
  } catch (error) {
    await dispose();
    throw error;
  }
}

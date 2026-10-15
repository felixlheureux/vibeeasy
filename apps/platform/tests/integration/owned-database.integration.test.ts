import { createConnectedDatabase, withConnectedDatabase } from "@vibeeasy/db";
import { sql } from "drizzle-orm";
import { expect, inject, it, vi } from "vitest";

it("uses one connected ordinary client for concurrent pg queries and Drizzle commit/rollback", async () => {
  const handle = await createConnectedDatabase(inject("databaseUrl"));
  const firstClient = handle.db.$client;
  const firstEnd = vi.spyOn(firstClient, "end");
  try {
    expect(firstClient.constructor.name).toBe("Client");
    const values = await Promise.all([
      handle.db.$client.query("select $1::int as value", [1]),
      handle.db.$client.query({ text: "select $1::int as value", values: [2] }),
      new Promise<number>((resolve, reject) => {
        handle.db.$client.query(
          "select $1::int as value",
          [3],
          (error, result) => {
            if (error) reject(error);
            else resolve(result.rows[0]?.value);
          },
        );
      }),
    ]);
    expect(
      values.map((value) =>
        typeof value === "number" ? value : value.rows[0]?.value,
      ),
    ).toEqual([1, 2, 3]);
    await handle.db.execute(
      sql`create temporary table owned_connection_test (value int)`,
    );
    await handle.db.transaction(async (tx) => {
      await tx.execute(sql`insert into owned_connection_test values (10)`);
    });
    await expect(
      handle.db.transaction(async (tx) => {
        await tx.execute(sql`insert into owned_connection_test values (20)`);
        throw new Error("rollback requested");
      }),
    ).rejects.toThrow("rollback requested");
    expect(
      (await handle.db.execute(sql`select value from owned_connection_test`))
        .rows,
    ).toEqual([{ value: 10 }]);
  } finally {
    await handle.close();
    await handle.close();
  }
  expect(firstEnd).toHaveBeenCalledOnce();

  const report = vi.fn();
  let secondClient: typeof firstClient | undefined;
  const result = await withConnectedDatabase(
    inject("databaseUrl"),
    async (db) => {
      secondClient = db.$client;
      return (await db.execute(sql`select 7::int as value`)).rows[0]?.value;
    },
    report,
  );
  expect(result).toBe(7);
  expect(report).not.toHaveBeenCalled();
  expect(secondClient).not.toBe(firstClient);
});

it("a failed connect closes its client and a later independent scope succeeds", async () => {
  const url = new URL(inject("databaseUrl"));
  url.pathname = "/missing_owned_connection_database";
  await expect(createConnectedDatabase(url.toString())).rejects.toThrow();
  await expect(
    withConnectedDatabase(
      inject("databaseUrl"),
      async (db) =>
        (await db.execute(sql`select 1::int as value`)).rows[0]?.value,
      () => {},
    ),
  ).resolves.toBe(1);
});

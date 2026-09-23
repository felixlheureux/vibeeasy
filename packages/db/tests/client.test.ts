import { Client } from "pg";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  RequestScopedClient,
  createDatabaseClient,
  createDb,
  resolveConnectionString,
} from "../src/index.js";

describe("packages/db client lifecycle", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("resolves connection string across supported input shapes", () => {
    expect(resolveConnectionString("postgres://user:pass@host/db")).toBe(
      "postgres://user:pass@host/db",
    );
    expect(
      resolveConnectionString({
        connectionString: "postgres://user:pass@host/db",
      }),
    ).toBe("postgres://user:pass@host/db");
    expect(
      resolveConnectionString({
        HYPERDRIVE: { connectionString: "postgres://user:pass@host/db" },
      }),
    ).toBe("postgres://user:pass@host/db");
  });

  it("createDatabaseClient instantiates RequestScopedClient without connecting upfront", async () => {
    const client = createDatabaseClient(
      "postgres://fake:fake@127.0.0.1:5432/fake",
    );
    expect(client).toBeInstanceOf(RequestScopedClient);

    // Ending an uninitiated client resolves immediately without error
    await expect(client.end()).resolves.toBeUndefined();
  });

  it("createDb wraps RequestScopedClient with drizzle and exposes $client", async () => {
    const db = createDb("postgres://fake:fake@127.0.0.1:5432/fake");
    expect(db.$client).toBeInstanceOf(RequestScopedClient);
    await expect(db.$client.end()).resolves.toBeUndefined();
  });

  it("connects lazily on first query invocation", async () => {
    const connectSpy = vi
      .spyOn(Client.prototype, "connect")
      .mockImplementation(async () => {});
    const querySpy = vi
      .spyOn(Client.prototype, "query")
      .mockImplementation((async () => ({ rows: [{ val: 1 }] })) as never);

    const client = createDatabaseClient(
      "postgres://fake:fake@127.0.0.1:5432/fake",
    );
    expect(connectSpy).not.toHaveBeenCalled();

    const res = await client.query("SELECT 1");
    expect(connectSpy).toHaveBeenCalledTimes(1);
    expect(querySpy).toHaveBeenCalledTimes(1);
    expect(res).toEqual({ rows: [{ val: 1 }] });

    await client.end();
  });

  it("serializes concurrent queries across the single client connection", async () => {
    const order: number[] = [];

    vi.spyOn(Client.prototype, "connect").mockImplementation(async () => {});
    vi.spyOn(Client.prototype, "query").mockImplementation((async (
      sql: string,
    ) => {
      const id = Number(sql.split(" ")[1]);
      order.push(id);
      return { rows: [{ id }] };
    }) as never);

    const client = createDatabaseClient(
      "postgres://fake:fake@127.0.0.1:5432/fake",
    );

    const results = await Promise.all([
      client.query("SELECT 1"),
      client.query("SELECT 2"),
      client.query("SELECT 3"),
    ]);

    expect(order).toEqual([1, 2, 3]);
    expect(results).toHaveLength(3);

    await client.end();
  });

  it("gracefully resolves end() if connection attempt fails", async () => {
    vi.spyOn(Client.prototype, "connect").mockImplementation(async () => {
      throw new Error("Connection refused");
    });

    const client = createDatabaseClient(
      "postgres://fake:fake@127.0.0.1:5432/fake",
    );

    await expect(client.query("SELECT 1")).rejects.toThrow("Connection refused");
    await expect(client.end()).resolves.toBeUndefined();
  });
});

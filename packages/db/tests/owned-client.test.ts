import type { Client } from "pg";
import { describe, expect, it, vi } from "vitest";
import {
  createConnectedDatabase,
  withConnectedDatabase,
} from "../src/index.js";

const input = "postgres://example:example@localhost/example";

function connection(connectFailure?: Error, closeFailure?: Error) {
  const connect = vi.fn(async () => {
    if (connectFailure) throw connectFailure;
  });
  const end = vi.fn(async () => {
    if (closeFailure) throw closeFailure;
  });
  const createClient = vi.fn(() => ({ connect, end }) as unknown as Client);
  return { connect, end, createClient };
}

describe("owned PostgreSQL connection", () => {
  it("connects before the action and closes once even without a query", async () => {
    const fixture = connection();
    const action = vi.fn(async () => "complete");
    const report = vi.fn();
    await expect(
      withConnectedDatabase(input, action, report, fixture.createClient),
    ).resolves.toBe("complete");
    expect(fixture.connect).toHaveBeenCalledOnce();
    expect(action).toHaveBeenCalledOnce();
    expect(fixture.end).toHaveBeenCalledOnce();
    expect(fixture.connect.mock.invocationCallOrder[0]).toBeLessThan(
      action.mock.invocationCallOrder[0]!,
    );
    expect(report).not.toHaveBeenCalled();
  });

  it("never reuses a failed client and preserves failed-connect cleanup", async () => {
    const primary = new Error("connect failed");
    const cleanup = new Error("close failed");
    const broken = connection(primary, cleanup);
    let caught: unknown;
    try {
      await createConnectedDatabase(input, broken.createClient);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(AggregateError);
    expect((caught as AggregateError).cause).toBe(primary);
    expect((caught as AggregateError).errors).toEqual([primary, cleanup]);
    expect(broken.connect).toHaveBeenCalledOnce();
    expect(broken.end).toHaveBeenCalledOnce();

    const healthy = connection();
    const handle = await createConnectedDatabase(input, healthy.createClient);
    await handle.close();
    await handle.close();
    expect(healthy.connect).toHaveBeenCalledOnce();
    expect(healthy.end).toHaveBeenCalledOnce();
  });

  it("keeps action failure primary when closing also fails", async () => {
    const primary = new Error("action failed");
    const cleanup = new Error("close failed");
    const fixture = connection(undefined, cleanup);
    let caught: unknown;
    try {
      await withConnectedDatabase(
        input,
        async () => {
          throw primary;
        },
        vi.fn(),
        fixture.createClient,
      );
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(AggregateError);
    expect((caught as AggregateError).cause).toBe(primary);
    expect((caught as AggregateError).errors).toEqual([primary, cleanup]);
    expect(fixture.end).toHaveBeenCalledOnce();
  });

  it("returns a completed action while reporting cleanup even if the sink fails", async () => {
    const cleanup = new Error("close failed");
    const fixture = connection(undefined, cleanup);
    const report = vi.fn(() => {
      throw new Error("sink failed");
    });
    await expect(
      withConnectedDatabase(input, async () => 42, report, fixture.createClient),
    ).resolves.toBe(42);
    expect(report).toHaveBeenCalledExactlyOnceWith(cleanup);
    expect(fixture.end).toHaveBeenCalledOnce();
  });
});

import { describe, expect, it } from "vitest";
import { BoundedBrowserEvents } from "./observer.js";

describe("bounded browser event history", () => {
  it("returns events between reads with deterministic cursor replay", () => {
    const ring = new BoundedBrowserEvents();
    const initial = ring.read(undefined, 20);
    expect(initial).toMatchObject({ events: [], gap: true, truncated: false });
    ring.record("console_error", "Console message");
    ring.record("http_error", "HTTP response", 503);
    const first = ring.read(initial.next_cursor, 1);
    expect(first.events).toEqual([
      { sequence: 1, kind: "console_error", detail: "Console message" },
    ]);
    expect(first.truncated).toBe(true);
    expect(ring.read(first.next_cursor, 20).events).toEqual([
      { sequence: 2, kind: "http_error", detail: "HTTP response", status: 503 },
    ]);
    expect(ring.read(first.next_cursor, 20).events).toEqual(
      ring.read(first.next_cursor, 20).events,
    );
  });

  it("bounds retention and reports stale, invalid, and restarted cursors", () => {
    const ring = new BoundedBrowserEvents();
    const old = ring.read(undefined, 20).next_cursor;
    for (let i = 0; i < 200; i++) ring.record("console_warn", "x".repeat(1000));
    const result = ring.read(old, 50);
    expect(result.events).toHaveLength(50);
    expect(result.events[0]?.sequence).toBe(137);
    expect(result.events[0]?.detail).toHaveLength(32);
    expect(result.gap).toBe(true);
    expect(result.truncated).toBe(true);
    expect(ring.read("invalid", 20).gap).toBe(true);
    expect(new BoundedBrowserEvents().read(result.next_cursor, 20).gap).toBe(
      true,
    );
  });
});

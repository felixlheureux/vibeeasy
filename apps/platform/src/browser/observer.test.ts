import { DEFAULT_QUOTA_POLICY, resolveRuntimeConfig } from "@vibeeasy/config";
import { describe, expect, it, vi } from "vitest";
import { BoundedBrowserEvents, BrowserObserver } from "./observer.js";

const playwright = vi.hoisted(() => ({ connect: vi.fn() }));
vi.mock("@cloudflare/playwright", () => ({ connect: playwright.connect }));

describe("bounded browser event history", () => {
  it("applies observation policy while retaining and paging events", async () => {
    const handlers = new Map<string, (...args: never[]) => void>();
    const page = {
      url: () => "https://preview.example/",
      context: () => context,
      on: vi.fn((kind: string, handler: (...args: never[]) => void) => {
        handlers.set(kind, handler);
      }),
      evaluate: vi.fn(async (script: string) =>
        script.includes("document.title")
          ? "title"
          : { elements: [], elements_truncated: false },
      ),
    };
    const context = {
      pages: () => [page],
      route: vi.fn(async () => {}),
      unroute: vi.fn(async () => {}),
      on: vi.fn(),
      off: vi.fn(),
    };
    playwright.connect.mockResolvedValue({
      contexts: () => [context],
      close: vi.fn(async () => {}),
      on: vi.fn(),
      isConnected: () => true,
    });
    const observer = new BrowserObserver(
      "generation",
      { ...DEFAULT_QUOTA_POLICY.observation, maxBrowserConsoleEvents: 1 },
      resolveRuntimeConfig().browser,
    );
    await observer.attach({} as never, {
      sessionId: "session",
      origin: "https://preview.example",
      generation: "generation",
    });
    try {
      handlers.get("console")?.({ type: () => "warning" } as never);
      handlers.get("console")?.({ type: () => "error" } as never);
      const result = await observer.inspect(undefined, 50);
      expect(result).not.toHaveProperty("url");
      expect(JSON.stringify(result)).not.toContain("preview.example");
      expect(result.events).toHaveLength(1);
      expect(result.events[0]?.sequence).toBe(2);
      expect(result.gap).toBe(true);
      expect(result.truncated).toBe(true);
    } finally {
      await observer.close();
    }
  });
  it("detaches an observer after the injected attachment duration", async () => {
    vi.useFakeTimers();
    try {
      const close = vi.fn(async () => {});
      const page = {
        url: () => "https://preview.example/",
        context: () => context,
        on: vi.fn(),
      };
      const context = {
        pages: () => [page],
        route: vi.fn(async () => {}),
        unroute: vi.fn(async () => {}),
        on: vi.fn(),
        off: vi.fn(),
      };
      playwright.connect.mockResolvedValue({
        contexts: () => [context],
        close,
        on: vi.fn(),
        isConnected: () => true,
      });
      const observer = new BrowserObserver(
        "generation",
        DEFAULT_QUOTA_POLICY.observation,
        resolveRuntimeConfig({
          browser: { observerAttachmentTimeoutMs: 40 },
        }).browser,
      );
      await observer.attach({} as never, {
        sessionId: "session",
        origin: "https://preview.example",
        generation: "generation",
      });
      expect(playwright.connect).toHaveBeenCalledWith(
        {},
        {
          sessionId: "session",
          persistent: true,
        },
      );
      expect(observer.active).toBe(true);
      await vi.advanceTimersByTimeAsync(40);
      expect(observer.active).toBe(false);
      expect(close).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });
  it("uses injected retention capacity", () => {
    const ring = new BoundedBrowserEvents(2);
    const cursor = ring.read(undefined, 2).next_cursor;
    ring.record("console_warn", "one");
    ring.record("console_warn", "two");
    ring.record("console_warn", "three");
    const result = ring.read(cursor, 2);
    expect(result.events.map((event) => event.sequence)).toEqual([2, 3]);
    expect(result.gap).toBe(true);
  });
  it("returns events between reads with deterministic cursor replay", () => {
    const ring = new BoundedBrowserEvents(
      DEFAULT_QUOTA_POLICY.observation.maxBrowserRetainedEvents,
    );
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
    const ring = new BoundedBrowserEvents(
      DEFAULT_QUOTA_POLICY.observation.maxBrowserRetainedEvents,
    );
    const old = ring.read(undefined, 20).next_cursor;
    for (let i = 0; i < 200; i++) ring.record("console_warn", "x".repeat(1000));
    const result = ring.read(old, 50);
    expect(result.events).toHaveLength(50);
    expect(result.events[0]?.sequence).toBe(
      201 - DEFAULT_QUOTA_POLICY.observation.maxBrowserRetainedEvents,
    );
    expect(result.events[0]?.detail).toHaveLength(32);
    expect(result.gap).toBe(true);
    expect(result.truncated).toBe(true);
    expect(ring.read("invalid", 20).gap).toBe(true);
    expect(
      new BoundedBrowserEvents(
        DEFAULT_QUOTA_POLICY.observation.maxBrowserRetainedEvents,
      ).read(result.next_cursor, 20).gap,
    ).toBe(true);
  });
});

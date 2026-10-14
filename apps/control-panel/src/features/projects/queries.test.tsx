import {
  focusManager,
  QueryClient,
  QueryObserver,
} from "@tanstack/react-query";
import { newId } from "@vibeeasy/contracts";
import { afterEach, expect, it, vi } from "vitest";
import { workspaceQuery } from "./queries";

const id = newId("project");
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  focusManager.setFocused(undefined);
});
it.each(["ready", "cold", "stopped"] as const)(
  "reads %s once without readiness polling and disposes the observer",
  async (status) => {
    vi.useFakeTimers();
    focusManager.setFocused(true);
    const fetch = vi.fn(async () =>
      Response.json({
        workspace: { status },
        development_process: { status: "not_running" },
      }),
    );
    vi.stubGlobal("fetch", fetch);
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const observer = new QueryObserver(client, workspaceQuery("account", id));
    const stop = observer.subscribe(() => {});
    try {
      await vi.advanceTimersByTimeAsync(60_000);
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(observer.getCurrentResult().data?.workspace.status).toBe(status);
      stop();
      await vi.advanceTimersByTimeAsync(60_000);
      expect(fetch).toHaveBeenCalledTimes(1);
    } finally {
      stop();
      client.clear();
    }
  },
);
it("aborts a detached workspace read and discards its late result", async () => {
  let signal: AbortSignal | undefined;
  let settle = (_: Response) => {};
  vi.stubGlobal(
    "fetch",
    vi.fn((_path, init) => {
      signal = init.signal;
      return new Promise<Response>((resolve) => {
        settle = resolve;
      });
    }),
  );
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const options = workspaceQuery("old-account", id);
  const observer = new QueryObserver(client, options);
  const stop = observer.subscribe(() => {});
  stop();
  expect(signal?.aborted).toBe(true);
  settle(
    Response.json({
      workspace: { status: "ready" },
      development_process: { status: "not_running" },
    }),
  );
  await Promise.resolve();
  expect(client.getQueryData(options.queryKey)).toBeUndefined();
  client.clear();
});

import {
  focusManager,
  QueryClient,
  QueryObserver,
} from "@tanstack/react-query";
import { dashboardQueryPolicy } from "@vibeeasy/config/browser";
import { newId, type WorkspaceState } from "@vibeeasy/contracts";
import { afterEach, expect, it, vi } from "vitest";
import { workspaceQuery } from "./queries";

const id = newId("project");
const available: WorkspaceState = {
  workspace: { status: "ready" },
  preview_start: { status: "available", reason: "none" },
  development_process: { status: "running" },
  preview: { status: "available", reason: "none" },
};
const connecting: WorkspaceState = {
  ...available,
  preview_start: { status: "unknown", reason: "observation_failed" },
  preview: { status: "unknown", reason: "observation_failed" },
};
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  focusManager.setFocused(undefined);
});
it.each([
  { workspace: { status: "ready" } },
  { ...available, development_process: { status: "not_running" } },
  connecting,
] satisfies WorkspaceState[])(
  "observes %j, pauses hidden, converges and disposes timers",
  async (initial) => {
    vi.useFakeTimers();
    focusManager.setFocused(true);
    let state = initial;
    const fetch = vi.fn(async () => Response.json(state));
    vi.stubGlobal("fetch", fetch);
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const options = workspaceQuery("account", id, false, true);
    const observer = new QueryObserver(client, options);
    const stop = observer.subscribe(() => {});
    try {
      await vi.advanceTimersByTimeAsync(0);
      expect(fetch).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(
        dashboardQueryPolicy.workingAppReadinessRefreshMs,
      );
      expect(fetch).toHaveBeenCalledTimes(2);
      focusManager.setFocused(false);
      await vi.advanceTimersByTimeAsync(
        dashboardQueryPolicy.workingAppReadinessRefreshMs * 2,
      );
      expect(fetch).toHaveBeenCalledTimes(2);
      focusManager.setFocused(true);
      state = available;
      await vi.advanceTimersByTimeAsync(
        dashboardQueryPolicy.workingAppReadinessRefreshMs,
      );
      expect(observer.getCurrentResult().data).toEqual(available);
      const count = fetch.mock.calls.length;
      await vi.advanceTimersByTimeAsync(
        dashboardQueryPolicy.workingAppReadinessRefreshMs * 2,
      );
      expect(fetch).toHaveBeenCalledTimes(count);
      client.setQueryData(options.queryKey, connecting);
      stop();
      await vi.advanceTimersByTimeAsync(
        dashboardQueryPolicy.workingAppReadinessRefreshMs * 2,
      );
      expect(fetch).toHaveBeenCalledTimes(count);
    } finally {
      stop();
      client.clear();
    }
  },
);
it.each([
  [{ workspace: { status: "cold" } }, false],
  [{ workspace: { status: "ready" } }, false],
  [{ ...available, development_process: { status: "not_running" } }, false],
  [
    {
      ...available,
      preview_start: { status: "unavailable", reason: "workspace_not_ready" },
    },
    false,
  ],
  [{ workspace: { status: "stopped" } }, false],
  [
    {
      ...available,
      preview: { status: "unavailable", reason: "application_unavailable" },
    },
    false,
  ],
  [connecting, true],
  [connecting, false],
] as const)("does not poll stable %j or loaded=%s", async (state, loaded) => {
  vi.useFakeTimers();
  focusManager.setFocused(true);
  const fetch = vi.fn(async () => Response.json(state));
  vi.stubGlobal("fetch", fetch);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const observer = new QueryObserver(
    client,
    workspaceQuery("account", id, loaded),
  );
  const stop = observer.subscribe(() => {});
  try {
    await vi.advanceTimersByTimeAsync(
      dashboardQueryPolicy.workingAppReadinessRefreshMs * 3,
    );
    expect(fetch).toHaveBeenCalledTimes(1);
  } finally {
    stop();
    client.clear();
  }
});
it("stops on read failure and recovers through explicit inspection", async () => {
  vi.useFakeTimers();
  focusManager.setFocused(true);
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json(connecting))
    .mockImplementation(async () => Response.json({ invalid: true }));
  vi.stubGlobal("fetch", fetch);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const observer = new QueryObserver(
    client,
    workspaceQuery("account", id, false, true),
  );
  const stop = observer.subscribe(() => {});
  try {
    await vi.advanceTimersByTimeAsync(
      dashboardQueryPolicy.workingAppReadinessRefreshMs,
    );
    expect(observer.getCurrentResult().isError).toBe(true);
    await vi.advanceTimersByTimeAsync(
      dashboardQueryPolicy.workingAppReadinessRefreshMs * 3,
    );
    expect(fetch).toHaveBeenCalledTimes(2);
    fetch.mockImplementation(async () => Response.json(available));
    await observer.refetch();
    expect(observer.getCurrentResult().data).toEqual(available);
  } finally {
    stop();
    client.clear();
  }
});
it("aborts a detached readiness read and discards its late result", async () => {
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
  settle(Response.json(available));
  await Promise.resolve();
  expect(client.getQueryData(options.queryKey)).toBeUndefined();
  client.clear();
});

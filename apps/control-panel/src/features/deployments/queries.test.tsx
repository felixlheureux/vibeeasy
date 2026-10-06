import {
  focusManager,
  QueryClient,
  QueryObserver,
} from "@tanstack/react-query";
import { dashboardQueryPolicy } from "@vibeeasy/config/browser";
import {
  type DeploymentResource,
  deploymentStepKeys,
  newId,
} from "@vibeeasy/contracts";
import { afterEach, expect, it, vi } from "vitest";
import { discardPrivateState } from "@/lib/query/isolation";
import { deploymentQuery } from "./queries";

const projectId = newId("project");
const deploymentId = newId("deployment");
function release(status: DeploymentResource["status"]): DeploymentResource {
  return {
    id: deploymentId,
    project_id: projectId,
    object: "deployment",
    status,
    current: false,
    desired: true,
    created_at: "2026-10-06T12:00:00Z",
    started_at: null,
    finished_at: null,
    cancel_requested_at: null,
    error: null,
    steps: deploymentStepKeys.map((key) => ({
      key,
      status: "pending",
      started_at: null,
      finished_at: null,
      error: null,
    })),
  };
}
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  focusManager.setFocused(undefined);
});

it.each(["queued", "running", "reconciling", "cancel_requested"] as const)(
  "refreshes %s, pauses when hidden and stops on terminal state/unmount",
  async (status) => {
    vi.useFakeTimers();
    focusManager.setFocused(true);
    let current = release(status);
    const fetch = vi.fn(async () => Response.json(current));
    vi.stubGlobal("fetch", fetch);
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const observer = new QueryObserver(
      client,
      deploymentQuery("account-a", projectId, deploymentId),
    );
    const stop = observer.subscribe(() => {});
    try {
      await vi.advanceTimersByTimeAsync(0);
      expect(fetch).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(
        dashboardQueryPolicy.activeReleaseRefreshMs,
      );
      expect(fetch).toHaveBeenCalledTimes(2);
      focusManager.setFocused(false);
      await vi.advanceTimersByTimeAsync(
        dashboardQueryPolicy.activeReleaseRefreshMs,
      );
      expect(fetch).toHaveBeenCalledTimes(2);
      focusManager.setFocused(true);
      current = release("succeeded");
      await vi.advanceTimersByTimeAsync(
        dashboardQueryPolicy.activeReleaseRefreshMs,
      );
      expect(observer.getCurrentResult().data?.status).toBe("succeeded");
      const settledReads = fetch.mock.calls.length;
      await vi.advanceTimersByTimeAsync(
        dashboardQueryPolicy.activeReleaseRefreshMs * 2,
      );
      expect(fetch).toHaveBeenCalledTimes(settledReads);
      client.setQueryData(
        deploymentQuery("account-a", projectId, deploymentId).queryKey,
        release(status),
      );
      stop();
      await vi.advanceTimersByTimeAsync(
        dashboardQueryPolicy.activeReleaseRefreshMs * 2,
      );
      expect(fetch).toHaveBeenCalledTimes(settledReads);
    } finally {
      stop();
      client.clear();
    }
  },
);

it("aborts an old route read and discards its late result", async () => {
  let signal: AbortSignal | undefined;
  let resolve: (response: Response) => void = () => {};
  vi.stubGlobal(
    "fetch",
    vi.fn((_path, init) => {
      signal = init.signal;
      return new Promise<Response>((done) => {
        resolve = done;
      });
    }),
  );
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const options = deploymentQuery("account-a", projectId, deploymentId);
  const observer = new QueryObserver(client, options);
  const stop = observer.subscribe(() => {});
  stop();
  expect(signal?.aborted).toBe(true);
  resolve(Response.json(release("running")));
  await Promise.resolve();
  expect(client.getQueryData(options.queryKey)).toBeUndefined();
  client.clear();
});

it("stops polling after an invalid response until an explicit read recovers", async () => {
  vi.useFakeTimers();
  focusManager.setFocused(true);
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json(release("running")))
    .mockImplementation(async () => Response.json({ unexpected: true }));
  vi.stubGlobal("fetch", fetch);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const observer = new QueryObserver(
    client,
    deploymentQuery("account-a", projectId, deploymentId),
  );
  const stop = observer.subscribe(() => {});
  try {
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(
      dashboardQueryPolicy.activeReleaseRefreshMs,
    );
    expect(observer.getCurrentResult().isError).toBe(true);
    await vi.advanceTimersByTimeAsync(
      dashboardQueryPolicy.activeReleaseRefreshMs * 2,
    );
    expect(fetch).toHaveBeenCalledTimes(2);
    fetch.mockImplementation(async () => Response.json(release("succeeded")));
    await observer.refetch();
    expect(observer.getCurrentResult().data?.status).toBe("succeeded");
  } finally {
    stop();
    client.clear();
  }
});

it("discards an old account's polling and pending result before the replacement account", async () => {
  vi.useFakeTimers();
  focusManager.setFocused(true);
  let signal: AbortSignal | undefined;
  let resolve: (response: Response) => void = () => {};
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json(release("running")))
    .mockImplementationOnce((_path, init) => {
      signal = init.signal;
      return new Promise<Response>((done) => {
        resolve = done;
      });
    })
    .mockImplementation(async () => Response.json(release("succeeded")));
  vi.stubGlobal("fetch", fetch);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const oldOptions = deploymentQuery("account-a", projectId, deploymentId);
  const oldObserver = new QueryObserver(client, oldOptions);
  const stopOld = oldObserver.subscribe(() => {});
  await vi.advanceTimersByTimeAsync(0);
  await vi.advanceTimersByTimeAsync(
    dashboardQueryPolicy.activeReleaseRefreshMs,
  );
  stopOld();
  await discardPrivateState(client, () => true);
  expect(signal?.aborted).toBe(true);
  const nextOptions = deploymentQuery("account-b", projectId, deploymentId);
  const nextObserver = new QueryObserver(client, nextOptions);
  const stopNext = nextObserver.subscribe(() => {});
  try {
    await vi.advanceTimersByTimeAsync(0);
    resolve(Response.json(release("running")));
    await vi.advanceTimersByTimeAsync(
      dashboardQueryPolicy.activeReleaseRefreshMs * 2,
    );
    expect(client.getQueryData(oldOptions.queryKey)).toBeUndefined();
    expect(nextObserver.getCurrentResult().data?.status).toBe("succeeded");
    expect(fetch).toHaveBeenCalledTimes(3);
  } finally {
    stopOld();
    stopNext();
    client.clear();
  }
});

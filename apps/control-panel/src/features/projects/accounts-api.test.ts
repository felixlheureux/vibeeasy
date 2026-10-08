import { newId } from "@vibeeasy/contracts";
import { afterEach, expect, it, vi } from "vitest";
import { ContractFailure, MutationOutcomeUnknown } from "@/lib/api/client";
import {
  createProjectFirstUser,
  readProjectAccounts,
  resetProjectFirstUserPassword,
} from "./api";

const project = newId("project");
const input = {
  email: " First@Example.com ",
  name: " First 人 ",
  password: " unchanged bytes ",
};
const signal = () => new AbortController().signal;
afterEach(() => vi.unstubAllGlobals());

it("validates before sending, preserves password bytes and carries same-origin cancellation", async () => {
  const fetch = vi.fn(
    async (_path: string, _init: RequestInit) =>
      new Response(null, { status: 204 }),
  );
  vi.stubGlobal("fetch", fetch);
  await expect(
    createProjectFirstUser(
      project,
      "working",
      { ...input, password: "short" },
      signal(),
    ),
  ).rejects.toThrow();
  await expect(
    createProjectFirstUser("invalid", "working", input, signal()),
  ).rejects.toThrow();
  await expect(
    createProjectFirstUser(project, "evil" as "working", input, signal()),
  ).rejects.toThrow();
  expect(fetch).not.toHaveBeenCalled();
  const abort = signal();
  await expect(
    createProjectFirstUser(project, "working", input, abort),
  ).resolves.toBeUndefined();
  expect(fetch).toHaveBeenCalledWith(
    `/api/projects/${project}/accounts/working/first-user`,
    {
      credentials: "same-origin",
      cache: "no-store",
      method: "POST",
      signal: abort,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "first@example.com",
        name: "First 人",
        password: input.password,
      }),
    },
  );
  await resetProjectFirstUserPassword(
    project,
    "live",
    { password: input.password, expected_version: 1 },
    abort,
  );
  expect(fetch.mock.calls.at(-1)?.[0]).toBe(
    `/api/projects/${project}/accounts/live/reset-password`,
  );
});

it("keeps passive unknown status and rejects cross-target or credential-bearing status", async () => {
  for (const body of [
    { target: "live", capability: true, state: "created" },
    {
      target: "working",
      capability: true,
      state: "created",
      password: input.password,
    },
  ]) {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json(body)),
    );
    await expect(
      readProjectAccounts(project, "working", signal()),
    ).rejects.toBeInstanceOf(ContractFailure);
  }
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({
        target: "working",
        capability: true,
        state: "unknown",
        reason: "outcome_unknown",
      }),
    ),
  );
  expect(await readProjectAccounts(project, "working", signal())).toMatchObject(
    { state: "unknown" },
  );
});

it("never resends passwords after disconnect, abort, malformed or wrong-target acknowledgement", async () => {
  for (const mutation of [
    () => createProjectFirstUser(project, "working", input, signal()),
    () =>
      resetProjectFirstUserPassword(
        project,
        "working",
        { password: input.password, expected_version: 0 },
        signal(),
      ),
  ]) {
    for (const handler of [
      async () => {
        throw new Error(input.password);
      },
      async () => {
        throw new DOMException("Aborted", "AbortError");
      },
      async () => Response.json({ password: input.password }),
      async () =>
        Response.json({
          state: "unknown",
          status: { target: "live", capability: true, state: "created" },
        }),
    ]) {
      const fetch = vi.fn(handler);
      vi.stubGlobal("fetch", fetch);
      await expect(mutation()).rejects.toBeInstanceOf(MutationOutcomeUnknown);
      expect(fetch).toHaveBeenCalledTimes(1);
    }
  }
});

it("does not infer reset success from an existing account after response loss", async () => {
  const fetch = vi.fn(async () =>
    Response.json({
      state: "unknown",
      status: {
        target: "live",
        capability: true,
        state: "created",
        email: "first@example.com",
        recovery: { state: "ready", version: 1 },
      },
    }),
  );
  vi.stubGlobal("fetch", fetch);
  expect(
    await resetProjectFirstUserPassword(
      project,
      "live",
      { password: input.password, expected_version: 0 },
      signal(),
    ),
  ).toMatchObject({ state: "unknown" });
  expect(fetch).toHaveBeenCalledTimes(1);
});

import { ControlPanelIdentitySchema, newId } from "@vibeeasy/contracts";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createProject } from "@/features/project-creation/api";
import {
  ContractFailure,
  getJson,
  HttpFailure,
  MutationOutcomeUnknown,
  NetworkFailure,
  postJson,
  postNoContent,
  RequestCancelled,
} from "./client";

afterEach(() => vi.unstubAllGlobals());

describe("browser API boundary", () => {
  it("uses same-origin credentials and forwards cancellation", async () => {
    const fetch = vi.fn(async () =>
      Response.json({ authenticated: true, accountScope: "a".repeat(64) }),
    );
    vi.stubGlobal("fetch", fetch);
    const controller = new AbortController();
    expect(
      (
        await getJson(
          "/api/identity",
          ControlPanelIdentitySchema,
          controller.signal,
        )
      ).accountScope,
    ).toBe("a".repeat(64));
    expect(fetch).toHaveBeenCalledWith("/api/identity", {
      credentials: "same-origin",
      cache: "no-store",
      signal: controller.signal,
    });
    await expect(
      getJson("https://other.example/api/identity", ControlPanelIdentitySchema),
    ).rejects.toThrow(TypeError);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("rejects malformed, HTML and empty success without fabricating identity", async () => {
    for (const response of [
      Response.json({ authenticated: true }),
      new Response("<html>login</html>", {
        headers: { "content-type": "text/html" },
      }),
      new Response(null, { status: 204 }),
    ]) {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => response),
      );
      await expect(
        getJson("/api/identity", ControlPanelIdentitySchema),
      ).rejects.toBeInstanceOf(ContractFailure);
    }
  });

  it("uses only canonical error fields and keeps malformed errors safe", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json(
          {
            type: "about:blank",
            status: 403,
            code: "auth.insufficient_scope",
            title: "Insufficient permission",
            detail: "Authorize the required access and try again.",
            retry: "after_user_action",
            next_action: "reauthorize",
            error_id: "err-safe",
          },
          {
            status: 403,
            headers: { "content-type": "application/problem+json" },
          },
        ),
      ),
    );
    await expect(
      getJson("/api/identity", ControlPanelIdentitySchema),
    ).rejects.toMatchObject({
      problem: { code: "auth.insufficient_scope", error_id: "err-safe" },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("secret", { status: 503 })),
    );
    await expect(
      getJson("/api/identity", ControlPanelIdentitySchema),
    ).rejects.toBeInstanceOf(HttpFailure);
  });

  it("distinguishes network failure from cancellation", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("private network detail");
      }),
    );
    await expect(
      getJson("/api/identity", ControlPanelIdentitySchema),
    ).rejects.toBeInstanceOf(NetworkFailure);
    const controller = new AbortController();
    controller.abort();
    await expect(
      getJson("/api/identity", ControlPanelIdentitySchema, controller.signal),
    ).rejects.toBeInstanceOf(RequestCancelled);
  });

  it("accepts only explicit no-content success and never replays an uncertain POST", async () => {
    const input = z.object({ name: z.string().min(1) });
    const output = z.object({ id: z.string() });
    const fetch = vi.fn(async () => {
      throw new TypeError("lost response");
    });
    vi.stubGlobal("fetch", fetch);
    await expect(
      postJson("/api/projects", { name: "Example" }, input, output),
    ).rejects.toBeInstanceOf(MutationOutcomeUnknown);
    expect(fetch).toHaveBeenCalledTimes(1);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 204 })),
    );
    await expect(
      postNoContent("/api/action", { name: "Example" }, input),
    ).resolves.toBeUndefined();
    await expect(
      postJson("/api/projects", { name: "Example" }, input, output),
    ).rejects.toBeInstanceOf(MutationOutcomeUnknown);
  });
});

it("retains original network/decode and bounded output issue provenance without replay", async () => {
  const original = new TypeError("network channel closed");
  const fetch = vi.fn().mockRejectedValue(original);
  vi.stubGlobal("fetch", fetch);
  await expect(getJson("/api/test", z.string())).rejects.toMatchObject({
    cause: original,
  });
  await expect(
    postJson("/api/test", {}, z.object({}), z.string()),
  ).rejects.toMatchObject({
    retry: "inspect_first",
    cause: { cause: original },
  });
  expect(fetch).toHaveBeenCalledTimes(2);
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response('{"private":"body-canary",', {
          headers: {
            "Content-Type": "application/json",
            "Request-Id": "req_safe",
            "Operation-Id": "11111111-1111-4111-8111-111111111111",
          },
        }),
    ),
  );
  await expect(getJson("/api/test", z.string())).rejects.toMatchObject({
    context: { stage: "response.decode", status: 200, request_id: "req_safe" },
    cause: expect.any(SyntaxError),
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({ name: 42, "dynamic-private-key": "private-value" }),
    ),
  );
  await expect(
    getJson("/api/test", z.object({ name: z.string() })),
  ).rejects.toMatchObject({
    context: {
      stage: "response.schema",
      issues: [{ code: "invalid_type", path: "name" }],
    },
    cause: expect.any(z.ZodError),
  });
  const inputFetch = vi.fn();
  vi.stubGlobal("fetch", inputFetch);
  await expect(
    postJson(
      "/api/test",
      { name: 42 as unknown as string },
      z.object({ name: z.string() }),
      z.string(),
    ),
  ).rejects.toBeInstanceOf(z.ZodError);
  expect(inputFetch).not.toHaveBeenCalled();
});

it("retains malformed HTTP provenance and validated upstream problem unchanged", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response("private", {
          status: 503,
          headers: { "Content-Type": "text/html" },
        }),
    ),
  );
  await expect(
    postNoContent("/api/test", {}, z.object({})),
  ).rejects.toMatchObject({
    retry: "inspect_first",
    cause: {
      status: 503,
      context: { stage: "response.status" },
      cause: { context: { stage: "response.content_type" } },
    },
  });
});

it("retains create identity mismatch as an owned inspect-first defect and preserves success", async () => {
  const input = {
    name: "Requested",
    template: "basic" as const,
    database_enabled: false,
  };
  const project = {
    id: newId("project"),
    object: "project",
    name: "Different",
    slug: "requested",
    database_enabled: false,
    created_at: "2026-10-14",
    updated_at: "2026-10-14",
    last_activity_at: "2026-10-14",
  };
  const fetch = vi.fn(async () => Response.json(project));
  vi.stubGlobal("fetch", fetch);
  await expect(
    createProject(input, new AbortController().signal),
  ).rejects.toMatchObject({
    retry: "inspect_first",
    cause: {
      context: { stage: "response.identity" },
      cause: {
        message:
          "Created Project result does not match submitted identity/state",
      },
    },
  });
  expect(fetch).toHaveBeenCalledTimes(1);
  project.name = input.name;
  await expect(
    createProject(input, new AbortController().signal),
  ).resolves.toMatchObject({ id: project.id, name: input.name });
});

it("keeps interrupted response reads operational rather than declaring a browser defect", async () => {
  const original = new TypeError("response channel disconnected");
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(
          new ReadableStream({
            start(controller) {
              controller.error(original);
            },
          }),
          { headers: { "Content-Type": "application/json" } },
        ),
    ),
  );
  await expect(getJson("/api/test", z.string())).rejects.toMatchObject({
    stage: "response.read",
    cause: original,
  });
});

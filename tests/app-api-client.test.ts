import { afterEach, expect, it, vi } from "vitest";
import { apiRequest } from "../templates/app/src/client/lib/api/client";
import { NotesResponseSchema } from "../templates/app/src/shared/contracts/notes";

afterEach(() => vi.unstubAllGlobals());
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

it("passes cancellation and same-origin JSON framing through the one transport", async () => {
  const fetch = vi.fn().mockResolvedValue(json({ notes: [] }));
  vi.stubGlobal("fetch", fetch);
  const controller = new AbortController();
  expect(
    await apiRequest("/api/notes", NotesResponseSchema, {
      signal: controller.signal,
    }),
  ).toEqual({ notes: [] });
  expect(fetch).toHaveBeenCalledWith(
    "/api/notes",
    expect.objectContaining({
      signal: controller.signal,
      credentials: "same-origin",
      method: "GET",
    }),
  );
});

it.each([
  json({ notes: [{ id: "wrong", text: "hello" }] }),
  json({ notes: [], extra: "private" }),
  new Response("<html>error</html>"),
  new Response("{", { headers: { "Content-Type": "application/json" } }),
])("rejects malformed or schema-invalid server state", async (response) => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
  await expect(
    apiRequest("/api/notes", NotesResponseSchema),
  ).rejects.toMatchObject({
    code: "invalid_response",
    message: "The server returned an invalid response.",
  });
});

it("bounds chunked success/error bodies and cancels the stream without exposing data", async () => {
  for (const status of [200, 500]) {
    let cancelled = false;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(new Uint8Array(300 * 1024));
      },
      cancel() {
        cancelled = true;
      },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(stream, {
          status,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );
    await expect(
      apiRequest("/api/notes", NotesResponseSchema),
    ).rejects.toBeInstanceOf(Error);
    expect(cancelled).toBe(true);
  }
});

it("uses only validated error codes and never raw server/provider wording", async () => {
  for (const body of [
    { error: { code: "invalid_input" } },
    { error: { code: "server_error", message: "SQL secret" } },
  ]) {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(body, 400)));
    await expect(
      apiRequest("/api/notes", NotesResponseSchema),
    ).rejects.toMatchObject({
      message:
        body.error.code === "invalid_input"
          ? "Check your note and try again."
          : "The server could not complete the request.",
    });
  }
});

it("does not retry an uncertain mutation and preserves explicit aborts", async () => {
  const fetch = vi.fn().mockRejectedValue(new Error("private network details"));
  vi.stubGlobal("fetch", fetch);
  await expect(
    apiRequest("/api/notes", NotesResponseSchema, {
      method: "POST",
      body: { text: "note" },
    }),
  ).rejects.toMatchObject({
    code: "network_error",
    message: "Could not reach the server.",
  });
  expect(fetch).toHaveBeenCalledTimes(1);
  const controller = new AbortController();
  controller.abort();
  fetch.mockRejectedValue(controller.signal.reason);
  await expect(
    apiRequest("/api/notes", NotesResponseSchema, {
      signal: controller.signal,
    }),
  ).rejects.toBe(controller.signal.reason);
});

it("sanitizes a body stream that fails after response headers arrive", async () => {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.error(new Error("private provider detail"));
    },
  });
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(stream, {
        headers: { "Content-Type": "application/json" },
      }),
    ),
  );
  await expect(
    apiRequest("/api/notes", NotesResponseSchema),
  ).rejects.toMatchObject({
    code: "invalid_response",
    message: "The server returned an invalid response.",
  });
});

import { focusManager } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { newId } from "@vibeeasy/contracts";
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { App } from "@/app/app";

const project = {
  id: newId("project"),
  object: "project",
  name: "長い Project 🦊",
  slug: "project",
  created_at: "2026-10-01T00:00:00Z",
  updated_at: "2026-10-01T00:00:00Z",
  last_activity_at: "2026-10-01T00:00:00Z",
};
const page = (data: unknown[], cursor: string | null = null) => ({
  object: "list",
  data,
  has_more: cursor !== null,
  next_cursor: cursor,
  url: "/v1/projects",
});
const server = setupServer(
  http.get("/api/identity", () =>
    HttpResponse.json({ authenticated: true, accountScope: "a".repeat(64) }),
  ),
);
beforeAll(() => {
  window.scrollTo = () => {};
  server.listen({ onUnhandledRequest: "error" });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  focusManager.setFocused(undefined);
  server.resetHandlers();
  window.history.replaceState({}, "", "/");
});
afterAll(() => server.close());

it("preserves loaded pages on a partial failure, retries the cursor, and opens a stable Project route", async () => {
  let cursorCalls = 0;
  const second = { ...project, id: newId("project"), name: "Second Project" };
  server.use(
    http.get("/api/projects", ({ request }) => {
      if (!new URL(request.url).searchParams.has("cursor"))
        return HttpResponse.json(page([project], "next"));
      cursorCalls++;
      return cursorCalls === 1
        ? HttpResponse.json({}, { status: 400 })
        : HttpResponse.json(page([project, second]));
    }),
    http.get(`/api/projects/${project.id}`, () =>
      HttpResponse.json({ ...project, name: "Renamed Project" }),
    ),
  );
  render(<App />);
  const user = userEvent.setup();
  await screen.findByRole("link", { name: project.name });
  await user.click(screen.getByRole("button", { name: "Load more Projects" }));
  await screen.findByRole("alert");
  expect(screen.getByRole("link", { name: project.name })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Retry loading more" }));
  await screen.findByRole("link", { name: second.name });
  expect(screen.getAllByRole("link", { name: project.name })).toHaveLength(1);
  await user.click(screen.getByRole("link", { name: project.name }));
  await screen.findByRole("heading", { name: "Renamed Project" });
  expect(window.location.pathname).toBe(`/projects/${project.id}`);
  await user.click(screen.getByRole("link", { name: "All Projects" }));
  await screen.findByRole("link", { name: project.name });
});

it("cancels obsolete searches and never replaces the latest result with an old response", async () => {
  let release: (() => void) | undefined;
  let searchSignal: AbortSignal | null | undefined;
  const fetchThrough = globalThis.fetch;
  vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    if (String(input).includes("q=A&") || String(input).endsWith("q=A"))
      searchSignal = init?.signal;
    return fetchThrough(input, init);
  });
  server.use(
    http.get("/api/projects", async ({ request }) => {
      const q = new URL(request.url).searchParams.get("q");
      if (q === "A") {
        request.signal.addEventListener("abort", () => {
          cancelled = true;
        });
        await new Promise<void>((resolve) => {
          release = resolve;
        });
      }
      return HttpResponse.json(page(q ? [{ ...project, name: q }] : [project]));
    }),
  );
  render(<App />);
  const user = userEvent.setup();
  await screen.findByRole("link", { name: project.name });
  await user.type(screen.getByLabelText("Search Projects"), "A");
  await waitFor(() => expect(release).toBeTypeOf("function"));
  await user.type(screen.getByLabelText("Search Projects"), "BC");
  await screen.findByRole("link", { name: "ABC" });
  release?.();
  await waitFor(() => expect(searchSignal?.aborted).toBe(true));
  expect(screen.queryByRole("link", { name: "A" })).toBeNull();
  expect(new URLSearchParams(window.location.search).get("q")).toContain("ABC");
});

it("distinguishes genuine empty, search-empty and invalid responses without exposing raw bodies", async () => {
  server.use(
    http.get("/api/projects", ({ request }) => {
      const q = new URL(request.url).searchParams.get("q");
      return q === "broken"
        ? new HttpResponse("private provider body", {
            headers: { "Content-Type": "text/html" },
          })
        : HttpResponse.json(page([]));
    }),
  );
  render(<App />);
  const user = userEvent.setup();
  await screen.findByRole("heading", { name: "Start with your AI assistant" });
  await user.type(screen.getByLabelText("Search Projects"), "missing");
  await screen.findByText("No Projects match this search.");
  expect(
    screen.queryByRole("heading", { name: "Start with your AI assistant" }),
  ).toBeNull();
  await user.clear(screen.getByLabelText("Search Projects"));
  await user.type(screen.getByLabelText("Search Projects"), "broken");
  await screen.findByRole("alert");
  expect(screen.queryByText("private provider body")).toBeNull();
  expect(
    screen.queryByRole("heading", { name: "Start with your AI assistant" }),
  ).toBeNull();
});

it("removes account A Project data before account B reads and rechecks expired sessions", async () => {
  let account = "a";
  let expired = false;
  server.use(
    http.get("/api/identity", () =>
      expired
        ? HttpResponse.json({}, { status: 401 })
        : HttpResponse.json({
            authenticated: true,
            accountScope: account.repeat(64),
          }),
    ),
    http.get("/api/projects", () =>
      expired
        ? HttpResponse.json({}, { status: 401 })
        : HttpResponse.json(page(account === "a" ? [project] : [])),
    ),
  );
  render(<App />);
  await screen.findByRole("link", { name: project.name });
  account = "b";
  focusManager.setFocused(false);
  focusManager.setFocused(true);
  await screen.findByRole("heading", { name: "Start with your AI assistant" });
  expect(screen.queryByRole("link", { name: project.name })).toBeNull();
  expired = true;
  await userEvent.click(
    screen.getByRole("button", { name: "Refresh Projects" }),
  );
  await screen.findByRole("heading", { name: "Welcome back" });
});

it("rejects malformed deep-link selectors before requesting product data", async () => {
  window.history.replaceState({}, "", "/projects/prj_invalid");
  render(<App />);
  await screen.findByRole("heading", { name: "This page could not load" });
});

it("keeps active-only empty distinct from a genuinely empty account and rejects malformed JSON", async () => {
  window.history.replaceState({}, "", "/?archived=false");
  let malformed = false;
  server.use(
    http.get("/api/projects", () =>
      HttpResponse.json(
        malformed
          ? {
              object: "list",
              data: [{ name: "invalid" }],
              has_more: false,
              url: "/v1/projects",
            }
          : page([]),
      ),
    ),
  );
  render(<App />);
  await screen.findByText(/No active Projects/);
  expect(
    screen.queryByRole("heading", { name: "Start with your AI assistant" }),
  ).toBeNull();
  malformed = true;
  await userEvent.click(
    screen.getByRole("button", { name: "Refresh Projects" }),
  );
  await screen.findByRole("alert");
  expect(screen.queryByRole("link", { name: "invalid" })).toBeNull();
});

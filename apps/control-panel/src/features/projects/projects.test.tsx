import { focusManager } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { newId } from "@vibeeasy/contracts";
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { App } from "@/app/app";
import { assistantGuides } from "@/features/getting-started/guides";
import { creationCatalogFixture } from "../project-creation/catalog-fixture";
import { ProjectsTable } from "./components/projects-table";

const project = {
  database_enabled: true,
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
  http.get("/api/project-creation", () =>
    HttpResponse.json(creationCatalogFixture),
  ),
  http.get("/api/projects/:id/production", ({ params }) =>
    HttpResponse.json({
      object: "production",
      project_id: params.id,
      production_url: null,
      current: null,
      desired: null,
      latest: null,
    }),
  ),
  http.get("/api/projects/:id/workspace", () =>
    HttpResponse.json({
      workspace: { status: "cold" },
      development_process: { status: "not_running" },
    }),
  ),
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
        : HttpResponse.json(
            page([
              {
                ...project,
                name: "Updated Project",
                archived_at: project.created_at,
              },
              second,
            ]),
          );
    }),
    http.get(`/api/projects/${project.id}`, () =>
      HttpResponse.json({ ...project, name: "Renamed Project" }),
    ),
  );
  render(<App />);
  const user = userEvent.setup();
  await screen.findByRole("link", { name: project.name });
  expect(
    screen.getByRole("link", { name: "New Project" }).getAttribute("href"),
  ).toBe("/projects/new");
  await user.click(screen.getByRole("button", { name: "Load more Projects" }));
  await screen.findByRole("alert");
  expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  expect(screen.getByText("1 Project loaded")).toBeTruthy();
  expect(screen.getByRole("link", { name: project.name })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Retry loading more" }));
  await screen.findByRole("link", { name: second.name });
  expect(cursorCalls).toBe(2);
  const table = screen.getByRole("table", {
    name: "Projects ordered by recent activity",
  });
  expect(
    within(table)
      .getAllByRole("columnheader")
      .map((cell) => cell.textContent),
  ).toEqual(["Project", "Lifecycle", "Last activity", "Created"]);
  const rows = within(table).getAllByRole("row");
  expect(rows).toHaveLength(3);
  if (!rows[1] || !rows[2]) throw new Error("Project rows missing");
  expect(
    within(rows[1]).getByRole("link", { name: "Updated Project" }),
  ).toBeTruthy();
  expect(within(rows[1]).getByText("Archived").getAttribute("data-tone")).toBe(
    "neutral",
  );
  expect(within(rows[2]).getByText("Active").getAttribute("data-tone")).toBe(
    "success",
  );
  expect(screen.getByText("2 Projects loaded")).toBeTruthy();
  expect(screen.getAllByRole("link", { name: "Updated Project" })).toHaveLength(
    1,
  );
  await user.click(screen.getByRole("link", { name: "Updated Project" }));
  await screen.findByRole("heading", { name: "Renamed Project" });
  expect(window.location.pathname).toBe(`/projects/${project.id}`);
  await user.click(
    within(screen.getByRole("navigation", { name: "Breadcrumb" })).getByRole(
      "link",
      { name: "Projects", exact: true },
    ),
  );
  await screen.findByRole("link", { name: "Updated Project" });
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

it("cancels an unmounted App read and keeps its late response out of a fresh mount", async () => {
  let signal: AbortSignal | null | undefined;
  const fetchThrough = globalThis.fetch;
  vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    if (String(input).startsWith("/api/projects?")) signal = init?.signal;
    return fetchThrough(input, init);
  });
  let matched = false;
  let release: () => void = () => {};
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  let finish: () => void = () => {};
  const finished = new Promise<void>((resolve) => {
    finish = resolve;
  });
  server.use(
    http.get("/api/projects", async () => {
      matched = true;
      try {
        await pending;
        return HttpResponse.json(page([project]));
      } finally {
        finish();
      }
    }),
  );
  const previous = render(<App />);
  try {
    await waitFor(() => expect(matched).toBe(true));
    previous.unmount();
    await waitFor(() => expect(signal?.aborted).toBe(true));

    const next = { ...project, id: newId("project"), name: "Fresh Project" };
    server.use(
      http.get("/api/projects", () => HttpResponse.json(page([next]))),
    );
    render(<App />);
    release();
    await finished;
    await screen.findByRole("link", { name: next.name });
    // Use the configured default wait: a truly absent old result must still
    // reject with the library's DOM diagnostics, rather than retry forever.
    await expect(
      screen.findByRole("link", { name: project.name }),
    ).rejects.toThrow("Unable to find role");
    expect(screen.getByRole("link", { name: next.name })).toBeTruthy();
  } finally {
    previous.unmount();
    release();
    if (matched) await finished;
  }
});

it("teaches each client and exposes its advanced guidance", async () => {
  let reads = 0;
  server.use(
    http.get("/api/projects", () => {
      reads++;
      return HttpResponse.json(page([]));
    }),
  );
  window.history.replaceState({}, "", "/guide");
  render(<App />);
  const user = userEvent.setup();
  await screen.findByRole("heading", { name: "Guide", exact: true });
  await user.click(screen.getByText("Connect your AI assistant"));
  for (const guide of assistantGuides) {
    const choice = screen.getByRole("radio", {
      name: guide.name,
      exact: true,
    });
    choice.focus();
    await user.keyboard(" ");
    expect((choice as HTMLInputElement).checked).toBe(true);
    expect(document.activeElement).toBe(choice);
    expect(screen.getByText(guide.intro)).toBeTruthy();
    for (const other of assistantGuides.filter(
      (item) => item.id !== guide.id,
    )) {
      expect(screen.queryByText(other.intro)).toBeNull();
      expect(
        (
          screen.getByRole("radio", {
            name: other.name,
            exact: true,
          }) as HTMLInputElement
        ).checked,
      ).toBe(false);
    }
    expect(screen.queryAllByRole("link", { name: /^Open / })).toHaveLength(
      guide.openUrl ? 1 : 0,
    );
    if (guide.openUrl)
      expect(
        screen
          .getByRole("link", {
            name: guide.openLabel ?? `Open ${guide.name}`,
          })
          .getAttribute("href"),
      ).toBe(guide.openUrl);
    const disclosure = screen.getByText(
      "Advanced details and official setup guide",
    );
    expect(disclosure.closest("details")?.open).toBe(false);
    await user.click(disclosure);
    expect(
      screen
        .getByRole("link", { name: `Official ${guide.name} guide` })
        .getAttribute("href"),
    ).toBe(guide.source);
    expect(screen.getByText("Connection URL")).toBeTruthy();
    expect(screen.queryByText(/^Connected$|^Complete$/)).toBeNull();
  }
  await user.click(screen.getByRole("radio", { name: "Claude", exact: true }));
  expect(
    screen.getByText(/Free accounts have a one-connector limit/),
  ).toBeTruthy();
  // Assistant selection and disclosure never create extra API reads.
  expect(reads).toBe(0);
});

it("copies only text, recovers clipboard failures and ignores replaced-guide completions", async () => {
  let reads = 0;
  server.use(
    http.get("/api/projects", () => {
      reads++;
      return HttpResponse.json(page([]));
    }),
  );
  window.history.replaceState({}, "", "/guide");
  render(<App />);
  const user = userEvent.setup();
  const clipboard = vi
    .spyOn(navigator.clipboard, "writeText")
    .mockResolvedValue();
  await screen.findByRole("heading", { name: "Guide", exact: true });
  await user.click(screen.getByText("Connect your AI assistant"));
  await user.click(screen.getByRole("radio", { name: "ChatGPT", exact: true }));
  await user.click(screen.getByRole("button", { name: "Copy connection URL" }));
  expect(clipboard).toHaveBeenLastCalledWith(
    "https://api-dev.vibeeasy.dev/mcp",
  );
  clipboard.mockRejectedValueOnce(new Error("clipboard denied"));
  await user.click(screen.getByRole("button", { name: "Copy connection URL" }));
  await screen.findByText(/Could not copy/);
  await user.click(screen.getByRole("button", { name: "Copy connection URL" }));
  expect(screen.queryByText(/Could not copy/)).toBeNull();
  // A clipboard completion from a replaced guide must not mark its successor.
  let releaseCopy: (() => void) | undefined;
  clipboard.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        releaseCopy = resolve;
      }),
  );
  await user.click(screen.getByRole("button", { name: "Copy connection URL" }));
  await user.click(screen.getByRole("radio", { name: "Claude", exact: true }));
  releaseCopy?.();
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Copy connection URL" }).textContent,
    ).toBe("Copy"),
  );
  // Client choices/copying have no API effect or polling loop.
  expect(reads).toBe(0);
});

it("observes a new Project and keeps getting-started navigation discoverable", async () => {
  let exists = false;
  server.use(
    http.get("/api/projects", () =>
      HttpResponse.json(page(exists ? [project] : [])),
    ),
  );
  render(<App />);
  const user = userEvent.setup();
  await screen.findByRole("heading", {
    name: "How would you like to get started?",
  });
  exists = true;
  await user.click(screen.getByRole("link", { name: "Projects", exact: true }));
  await screen.findByRole("link", { name: project.name });
  expect(
    screen.queryByRole("heading", {
      name: "How would you like to get started?",
    }),
  ).toBeNull();
  await user.click(screen.getByRole("link", { name: "Guide" }));
  await screen.findByRole("heading", { name: "Guide" });
  await user.click(screen.getByText("Connect your AI assistant"));
  await user.click(screen.getByRole("radio", { name: "Claude", exact: true }));
  expect(
    screen.getByText(/Automatic saves before Working rests are for recovery/),
  ).toBeTruthy();
  await user.click(screen.getByRole("link", { name: "View Projects" }));
  await screen.findByRole("link", { name: project.name });
  await user.click(screen.getByRole("link", { name: "Guide" }));
  await screen.findByRole("heading", { name: "Guide" });
});

it("does not offer empty-account onboarding before a successful read or after an outage", async () => {
  let release: (() => void) | undefined;
  server.use(
    http.get("/api/projects", async () => {
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return HttpResponse.json({}, { status: 400 });
    }),
  );
  render(<App />);
  await screen.findByText("Loading Projects…");
  await waitFor(() => expect(release).toBeTypeOf("function"));
  expect(
    screen.queryByRole("heading", {
      name: "How would you like to get started?",
    }),
  ).toBeNull();
  release?.();
  await screen.findByRole("alert");
  expect(
    screen.queryByRole("heading", {
      name: "How would you like to get started?",
    }),
  ).toBeNull();
  expect(screen.getByRole("link", { name: "Guide" })).toBeTruthy();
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
  await screen.findByRole("heading", {
    name: "How would you like to get started?",
  });
  window.history.replaceState({}, "", "/?q=missing");
  cleanup();
  render(<App />);
  await screen.findByText(/No Projects match/);
  expect(
    screen.queryByRole("heading", {
      name: "How would you like to get started?",
    }),
  ).toBeNull();
  cleanup();
  window.history.replaceState({}, "", "/?q=broken");
  render(<App />);
  await screen.findByRole("alert");
  expect(screen.queryByText("private provider body")).toBeNull();
  expect(
    screen.queryByRole("heading", {
      name: "How would you like to get started?",
    }),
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
  await screen.findByRole("heading", {
    name: "How would you like to get started?",
  });
  expect(screen.queryByRole("link", { name: project.name })).toBeNull();
  expired = true;
  focusManager.setFocused(false);
  focusManager.setFocused(true);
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
    screen.queryByRole("heading", {
      name: "How would you like to get started?",
    }),
  ).toBeNull();
  malformed = true;
  await userEvent.click(
    screen.getByRole("button", { name: "Refresh Projects" }),
  );
  await screen.findByRole("alert");
  expect(screen.queryByRole("link", { name: "invalid" })).toBeNull();
});

it("renders safe date fallbacks and full Unicode link names in the feature table", async () => {
  const name = "長い Project 🦊".repeat(15);
  const root = createRootRoute({
    component: () => (
      <ProjectsTable
        projects={[
          {
            database_enabled: true,
            ...project,
            object: "project",
            name,
            created_at: "unavailable",
            last_activity_at: project.last_activity_at,
          },
        ]}
      />
    ),
  });
  const router = createRouter({
    routeTree: root,
    history: createMemoryHistory(),
  });
  render(<RouterProvider router={router} />);
  const table = await screen.findByRole("table");
  expect(within(table).getByRole("link", { name }).textContent).toBe(name);
  expect(within(table).getByText(project.slug)).toBeTruthy();
  for (const fallback of within(table).getAllByText("Unavailable"))
    expect(fallback.closest("time")).toBeNull();
  expect(table.querySelector("time")?.dateTime).toBe(
    "2026-10-01T00:00:00.000Z",
  );
  const region = screen.getByRole("region", {
    name: "Projects table",
    exact: true,
  });
  region.focus();
  expect(document.activeElement).toBe(region);
});

it("resets cursor continuation on archive changes and keeps focus during a same-scope refresh", async () => {
  const requests: URL[] = [];
  let release: (() => void) | undefined;
  let refresh = false;
  server.use(
    http.get("/api/projects", async ({ request }) => {
      const url = new URL(request.url);
      requests.push(url);
      if (refresh)
        await new Promise<void>((resolve) => {
          release = resolve;
        });
      return HttpResponse.json(
        page(
          [project],
          url.searchParams.get("include_archived") === "true" ? "next" : null,
        ),
      );
    }),
  );
  render(<App />);
  const user = userEvent.setup();
  await screen.findByRole("link", { name: project.name });
  await user.click(screen.getByRole("button", { name: "Load more Projects" }));
  await waitFor(() =>
    expect(
      requests.some((url) => url.searchParams.get("cursor") === "next"),
    ).toBe(true),
  );
  await user.click(
    screen.getByRole("button", { name: "Include archived", exact: true }),
  );
  await waitFor(() =>
    expect(requests.at(-1)?.searchParams.get("include_archived")).toBe("false"),
  );
  expect(requests.at(-1)?.searchParams.has("cursor")).toBe(false);
  await screen.findByRole("link", { name: project.name });
  await waitFor(() =>
    expect(
      screen
        .getByRole("button", { name: "Refresh Projects" })
        .hasAttribute("disabled"),
    ).toBe(false),
  );
  refresh = true;
  const search = screen.getByLabelText("Search Projects");
  await user.click(screen.getByRole("button", { name: "Refresh Projects" }));
  search.focus();
  await screen.findByText("Refreshing Projects…");
  expect(screen.getByRole("link", { name: project.name })).toBeTruthy();
  expect(document.activeElement).toBe(search);
  release?.();
  await waitFor(() =>
    expect(screen.queryByText("Refreshing Projects…")).toBeNull(),
  );
  expect(document.activeElement).toBe(search);
});

it("recovers search-empty and active-only empty through the existing URL filters", async () => {
  window.history.replaceState({}, "", "/?archived=false");
  server.use(
    http.get("/api/projects", ({ request }) => {
      const params = new URL(request.url).searchParams;
      return HttpResponse.json(
        page(
          params.has("q") || params.get("include_archived") === "false"
            ? []
            : [{ ...project, archived_at: project.created_at }],
        ),
      );
    }),
  );
  render(<App />);
  await screen.findByRole("heading", { name: "No active Projects" });
  await userEvent.click(
    screen.getByRole("button", { name: "Include archived Projects" }),
  );
  await screen.findByRole("link", { name: project.name });
  expect(
    screen
      .getByRole("button", { name: "Include archived" })
      .getAttribute("aria-pressed"),
  ).toBe("true");
  await userEvent.type(screen.getByLabelText("Search Projects"), "<missing>");
  await screen.findByRole("heading", { name: "No Projects match “<missing>”" });
  await userEvent.click(
    screen.getByRole("button", { name: "Clear Project search" }),
  );
  await screen.findByRole("link", { name: project.name });
});

it("retains readable identities and the loaded count when a refresh fails", async () => {
  let failed = false;
  server.use(
    http.get("/api/projects", () =>
      failed
        ? HttpResponse.json({}, { status: 400 })
        : HttpResponse.json(page([project])),
    ),
  );
  render(<App />);
  await screen.findByRole("link", { name: project.name });
  const search = screen.getByLabelText("Search Projects");
  failed = true;
  await userEvent.click(
    screen.getByRole("button", { name: "Refresh Projects" }),
  );
  search.focus();
  await screen.findByRole("alert");
  expect(screen.getByRole("link", { name: project.name })).toBeTruthy();
  expect(screen.getByText(project.slug)).toBeTruthy();
  expect(screen.getByText("1 Project loaded")).toBeTruthy();
  expect(
    screen.queryByRole("heading", {
      name: /No Projects|No active Projects|How would you like to get started?/,
    }),
  ).toBeNull();
  expect(document.activeElement).toBe(search);
  failed = false;
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  expect(screen.getByRole("link", { name: project.name })).toBeTruthy();
});

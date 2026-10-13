import { focusManager } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  buildPreviewHost,
  newId,
  type WorkspaceState,
} from "@vibeeasy/contracts";
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  it,
  vi,
} from "vitest";
import { App } from "@/app/app";
import { previewCoordinates } from "@/lib/env";

const id = newId("project");
const host = buildPreviewHost(id, previewCoordinates.baseHost, "prj-");
const url = `https://${host}/s/private-signed-capability`;
const available: WorkspaceState = {
  workspace: { status: "ready" },
  preview_start: { status: "available", reason: "none" },
  development_process: { status: "running" },
  preview: { status: "available", reason: "none" },
};
const connecting: WorkspaceState = {
  ...available,
  preview: { status: "unavailable", reason: "preview_route_unavailable" },
};
let readiness: WorkspaceState;
let requests = 0;
let reads = 0;
const server = setupServer(
  http.get("/api/identity", () =>
    HttpResponse.json({ authenticated: true, accountScope: "a".repeat(64) }),
  ),
  http.get(`/api/projects/${id}`, () =>
    HttpResponse.json({
      database_enabled: true,
      id,
      object: "project",
      name: "Overview Project",
      slug: "test",
      created_at: "now",
      updated_at: "now",
      last_activity_at: "now",
    }),
  ),
  http.get(`/api/projects/${id}/production`, () =>
    HttpResponse.json({
      object: "production",
      project_id: id,
      production_url: null,
      current: null,
      desired: null,
      latest: null,
    }),
  ),
  http.get(`/api/projects/${id}/workspace`, () => {
    reads++;
    return HttpResponse.json(readiness);
  }),
  http.post(`/api/projects/${id}/workspace/preview-start`, () => {
    requests++;
    return HttpResponse.json({ preview_url: url });
  }),
  http.post(`/api/projects/${id}/workspace/ensure`, () => {
    throw new Error("Dashboard must never start compute");
  }),
);
beforeAll(() => {
  window.scrollTo = () => {};
  server.listen({ onUnhandledRequest: "error" });
});
afterEach(() => {
  cleanup();
  focusManager.setFocused(undefined);
  server.resetHandlers();
  vi.restoreAllMocks();
  window.history.replaceState({}, "", "/");
});
beforeEach(() => {
  readiness = { workspace: { status: "cold" } };
});
afterAll(() => server.close());
function mount(search = "") {
  readiness ??= { workspace: { status: "cold" } };
  requests = 0;
  reads = 0;
  window.history.replaceState({}, "", `/projects/${id}${search}`);
  return render(<App />);
}
async function startPreview() {
  await userEvent.click(
    await screen.findByRole("button", { name: "Start preview", exact: true }),
  );
}
async function openPreview() {
  await startPreview();
  return screen.findByTitle("Working app");
}
async function refresh() {
  await userEvent.click(
    screen.getByRole("button", { name: "Refresh working app status" }),
  );
}

it("announces an in-flight Working inspection without implying readiness", async () => {
  mount();
  await screen.findByText("Your app is resting");
  let settle = () => {};
  const pending = new Promise<void>((resolve) => {
    settle = resolve;
  });
  server.use(
    http.get(`/api/projects/${id}/workspace`, async () => {
      await pending;
      return HttpResponse.json(readiness);
    }),
  );
  try {
    await refresh();
    const button = screen.getByRole("button", {
      name: "Refresh working app status",
    }) as HTMLButtonElement;
    await screen.findByText("Refreshing working app status…");
    expect(button.disabled).toBe(true);
    expect(button.textContent).toContain("Refreshing…");
    expect(screen.getByText("Your app is resting")).toBeTruthy();
    expect(screen.queryByText("Ready", { exact: true })).toBeNull();
    expect(requests).toBe(0);
    settle();
    await waitFor(() => expect(button.disabled).toBe(false));
    expect(screen.queryByText("Refreshing working app status…")).toBeNull();
  } finally {
    settle();
  }
});

it("reflects trusted content-free development states without replacing the iframe or polling", async () => {
  readiness = available;
  mount();
  const frame = (await openPreview()) as HTMLIFrameElement;
  fireEvent.load(frame);
  await screen.findByText("Ready", { exact: true });
  const beforeReads = reads;
  const beforeRequests = requests;
  for (const [state, label] of [
    ["updating", "Updating…"],
    ["connected", "Ready"],
    ["reconnecting", "Reconnecting…"],
    ["connected", "Ready"],
    ["error", "Needs attention"],
  ]) {
    fireEvent(
      window,
      new MessageEvent("message", {
        origin: new URL(url).origin,
        source: frame.contentWindow,
        data: { source: "vibeeasy-working-app", version: 1, state },
      }),
    );
    await screen.findByText(label ?? "", { exact: true });
    expect(screen.getByTitle("Working app")).toBe(frame);
    expect(frame.getAttribute("src")).toBe(url);
    expect(reads).toBe(beforeReads);
    expect(requests).toBe(beforeRequests);
  }
  expect(screen.getByText("Your latest changes need attention.")).toBeTruthy();
  fireEvent.load(frame);
  expect(screen.getByText("Needs attention", { exact: true })).toBeTruthy();
  fireEvent(
    window,
    new MessageEvent("message", {
      origin: new URL(url).origin,
      source: frame.contentWindow,
      data: { source: "vibeeasy-working-app", version: 1, state: "connected" },
    }),
  );
  await screen.findByText("Ready", { exact: true });
  expect(screen.queryByText("Your latest changes need attention.")).toBeNull();
  fireEvent(
    window,
    new MessageEvent("message", {
      origin: new URL(url).origin,
      source: frame.contentWindow,
      data: {
        source: "vibeeasy-working-app",
        version: 1,
        state: "reconnecting",
      },
    }),
  );
  await screen.findByText("Reconnecting…", { exact: true });
  fireEvent.load(frame);
  await screen.findByText("Ready", { exact: true });
  expect(screen.getByTitle("Working app")).toBe(frame);
  expect(reads).toBe(beforeReads);
  expect(requests).toBe(beforeRequests);
});

it("rejects other windows, origins, stale frames and malformed or content-bearing messages", async () => {
  readiness = available;
  mount();
  const frame = (await openPreview()) as HTMLIFrameElement;
  fireEvent.load(frame);
  await screen.findByText("Ready", { exact: true });
  const data = { source: "vibeeasy-working-app", version: 1, state: "error" };
  for (const invalid of [
    { origin: "https://attacker.invalid" },
    { origin: "null" },
    { origin: `${new URL(url).origin}.attacker.invalid` },
    { source: window },
    { source: null },
    { data: { ...data, version: 2 } },
    { data: { ...data, state: "unavailable" } },
    { data: { ...data, detail: "customer secret".repeat(10000) } },
    { data: { ...data, source: "customer secret".repeat(10000) } },
    { data: JSON.stringify(data) },
    { data: null },
    { data: [data] },
    { data: { source: data.source, state: data.state } },
  ]) {
    fireEvent(
      window,
      new MessageEvent("message", {
        origin: new URL(url).origin,
        source: frame.contentWindow,
        data,
        ...invalid,
      }),
    );
    expect(screen.getByText("Ready", { exact: true })).toBeTruthy();
    expect(screen.queryByText("Needs attention")).toBeNull();
    expect(document.body.textContent).not.toContain("customer secret");
  }
  const oldWindow = frame.contentWindow;
  readiness = { workspace: { status: "stopped" } };
  await refresh();
  await screen.findByText("Your app is resting");
  readiness = available;
  await refresh();
  const replacement = await openPreview();
  expect(replacement).not.toBe(frame);
  fireEvent.load(replacement);
  await screen.findByText("Ready", { exact: true });
  fireEvent(
    window,
    new MessageEvent("message", {
      origin: new URL(url).origin,
      source: oldWindow,
      data,
    }),
  );
  expect(screen.queryByText("Needs attention")).toBeNull();
  await userEvent.click(screen.getByRole("link", { name: "Live · Public" }));
  await screen.findByText("Not published yet", { exact: true });
  fireEvent(
    window,
    new MessageEvent("message", {
      origin: new URL(url).origin,
      source: oldWindow,
      data,
    }),
  );
  expect(screen.queryByText("Needs attention")).toBeNull();
});

it.each(["cold", "stopped"] as const)(
  "rests for %s without a capability or compute start",
  async (status) => {
    readiness = { workspace: { status } };
    mount();
    await screen.findByText("Your app is resting");
    expect(screen.queryByTitle("Working app")).toBeNull();
    expect(requests).toBe(0);
    expect(
      screen.getByText(
        "Continue building with your AI assistant to start it again.",
      ),
    ).toBeTruthy();
  },
);
it.each([
  [{ workspace: { status: "ready" } }, "The working app could not be reached."],
  [
    {
      ...available,
      preview_start: { status: "unknown", reason: "observation_failed" },
    },
    "Checking the active workspace…",
  ],
  [
    {
      ...available,
      preview_start: { status: "unavailable", reason: "workspace_not_ready" },
    },
    "The working app could not be reached.",
  ],
] as const)(
  "withholds startup for missing, unknown or fenced eligibility %j",
  async (state, copy) => {
    readiness = state;
    mount();
    await screen.findByText(copy);
    expect(requests).toBe(0);
    expect(screen.queryByTitle("Working app")).toBeNull();
    expect(screen.queryByRole("button", { name: "Start preview" })).toBeNull();
  },
);
it("observes active/no-server Available without starting on refresh or focus, then preserves one clicked frame", async () => {
  mount();
  await screen.findByText("Your app is resting");
  readiness = {
    ...available,
    development_process: { status: "not_running" },
    preview: {
      status: "unavailable",
      reason: "development_process_not_running",
    },
  };
  await refresh();
  await screen.findByText("Available", { exact: true });
  expect(
    screen.getByText("Available", { exact: true }).getAttribute("data-tone"),
  ).toBe("success");
  await refresh();
  focusManager.setFocused(false);
  focusManager.setFocused(true);
  await waitFor(() => expect(reads).toBeGreaterThan(2));
  expect(requests).toBe(0);
  expect(screen.queryByTitle("Working app")).toBeNull();
  // The server rechecks eligibility and supplies actual process/route readiness.
  readiness = available;
  const frame = await openPreview();
  expect(requests).toBe(1);
  fireEvent.load(frame);
  await screen.findByText("Ready", { exact: true });
  readiness = connecting;
  await refresh();
  expect(screen.getByTitle("Working app")).toBe(frame);
  readiness = available;
  await refresh();
  expect(screen.getByTitle("Working app")).toBe(frame);
  expect(requests).toBe(1);
  readiness = { workspace: { status: "stopped" } };
  await refresh();
  await screen.findByText("Your app is resting");
  expect(screen.queryByTitle("Working app")).toBeNull();
  readiness = available;
  await refresh();
  await screen.findByText("Available", { exact: true });
  expect(requests).toBe(1);
});
it.each(["minimal", "extra-fields"])(
  "validates and isolates a fresh click-started capability from %s server results",
  async (version) => {
    readiness = available;
    const store = vi.spyOn(Storage.prototype, "setItem");
    server.use(
      http.get(`/api/projects/${id}/workspace`, () =>
        HttpResponse.json({
          ...available,
          workspace: {
            status: "ready",
            ...(version === "extra-fields"
              ? { workspace_id: "hidden-workspace-id" }
              : {}),
          },
        }),
      ),
    );
    mount();
    const frame = await openPreview();
    expect(frame.getAttribute("src")).toBe(url);
    expect(frame.getAttribute("sandbox")).toBe(
      "allow-scripts allow-same-origin allow-forms",
    );
    expect(frame.getAttribute("referrerpolicy")).toBe("no-referrer");
    expect(frame.getAttribute("allow")).toContain("fullscreen 'none'");
    expect(document.querySelector(`a[href="${url}"]`)).toBeNull();
    expect(store).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toMatch(
      /private-signed-capability|hidden-workspace-id/,
    );
    // Source download now owns checkpoint wording in the Project header;
    // Working still exposes neither provider details nor operational controls.
    expect(
      screen.getByRole("region", { name: "Working", exact: true }).textContent,
    ).not.toMatch(/Development|Production|Checkpoint|HMR/);
    expect(
      within(
        screen.getByRole("region", { name: "Working", exact: true }),
      ).queryByRole("button", { name: /Copy|Share/ }),
    ).toBeNull();
    await refresh();
    expect(requests).toBe(1);
  },
);
it.each([
  "https://attacker.invalid/s/private",
  `https://${host}/s/private?copy=1`,
  `https://${host}/s/private#fragment`,
  `https://${buildPreviewHost(newId("project"), previewCoordinates.baseHost, "prj-")}/s/private`,
  "not a url",
])("rejects unsafe capabilities without replay: %s", async (preview_url) => {
  readiness = available;
  server.use(
    http.post(`/api/projects/${id}/workspace/preview-start`, () => {
      requests++;
      return HttpResponse.json({ preview_url });
    }),
  );
  mount();
  await startPreview();
  await screen.findByText("The working app could not be reached.");
  expect(screen.queryByTitle("Working app")).toBeNull();
  await refresh();
  expect(requests).toBe(1); // Invalid navigation is a settled security failure.
});
it("does not replay unknown capability outcomes on unchanged available inspections", async () => {
  readiness = available;
  server.use(
    http.post(`/api/projects/${id}/workspace/preview-start`, () => {
      requests++;
      return HttpResponse.error();
    }),
  );
  mount();
  await startPreview();
  await screen.findByText(/Preview startup could not be confirmed/);
  await waitFor(() => expect(reads).toBeGreaterThan(1));
  expect(requests).toBe(1);
  expect(
    screen.queryByRole("button", { name: "Starting preview…" }),
  ).toBeNull();
  readiness = connecting;
  await refresh();
  await screen.findByText("Available", { exact: true });
  expect(requests).toBe(1);
  server.use(
    http.post(`/api/projects/${id}/workspace/preview-start`, () => {
      requests++;
      return HttpResponse.json({ preview_url: url });
    }),
  );
  readiness = available;
  await refresh();
  await openPreview();
  expect(requests).toBe(2);
});
it("inspects initial frame failure and requires another deliberate click", async () => {
  readiness = available;
  mount();
  const frame = await openPreview();
  readiness = connecting;
  fireEvent.error(frame);
  await waitFor(() => expect(screen.queryByTitle("Working app")).toBeNull());
  await screen.findByText("The working app could not be reached.");
  expect(requests).toBe(1);
  readiness = available;
  await refresh();
  await openPreview();
  expect(requests).toBe(2);
});
it("enables startup independently of old application-unavailable observations", async () => {
  readiness = {
    ...available,
    preview: { status: "unavailable", reason: "application_unavailable" },
  };
  mount();
  await screen.findByText("Available", { exact: true });
  expect(requests).toBe(0);
  expect(document.body.textContent).not.toMatch(/broken|code failed/i);
});
it.each(["route", "live", "project", "account"])(
  "fences a pending capability on %s replacement",
  async (replacement) => {
    readiness = available;
    let settle = () => {};
    const pending = new Promise<void>((resolve) => {
      settle = resolve;
    });
    server.use(
      http.post(`/api/projects/${id}/workspace/preview-start`, async () => {
        requests++;
        await pending;
        return HttpResponse.json({ preview_url: url });
      }),
    );
    mount();
    try {
      await startPreview();
      await waitFor(() => expect(requests).toBe(1));
      if (replacement === "route") {
        await userEvent.click(
          within(
            screen.getByRole("navigation", { name: "Global navigation" }),
          ).getByRole("link", { name: "Guide", exact: true }),
        );
        await screen.findByRole("heading", { name: "Guide" });
      } else if (replacement === "live") {
        await userEvent.click(
          screen.getByRole("link", { name: "Live · Public" }),
        );
        await screen.findByText("Not published yet");
      } else if (replacement === "project") {
        const other = newId("project");
        server.use(
          http.get(`/api/projects/${other}`, () =>
            HttpResponse.json({
              database_enabled: true,
              id: other,
              object: "project",
              name: "Other Project",
              slug: "other",
              created_at: "now",
              updated_at: "now",
              last_activity_at: "now",
            }),
          ),
          http.get(`/api/projects/${other}/workspace`, () =>
            HttpResponse.json({ workspace: { status: "cold" } }),
          ),
        );
        window.history.pushState({}, "", `/projects/${other}`);
        window.dispatchEvent(new PopStateEvent("popstate"));
        await screen.findByRole("heading", { name: "Other Project" });
        await screen.findByText("Your app is resting");
      } else {
        readiness = { workspace: { status: "cold" } };
        server.use(
          http.get("/api/identity", () =>
            HttpResponse.json({
              authenticated: true,
              accountScope: "b".repeat(64),
            }),
          ),
        );
        focusManager.setFocused(false);
        focusManager.setFocused(true);
        await screen.findByText("Your app is resting");
      }
      settle();
      await waitFor(() =>
        expect(screen.queryByTitle("Working app")).toBeNull(),
      );
    } finally {
      settle();
    }
  },
);
it("discards unauthorized state through the expired-session flow", async () => {
  readiness = available;
  server.use(
    http.post(`/api/projects/${id}/workspace/preview-start`, () => {
      server.use(
        http.get("/api/identity", () => HttpResponse.json({}, { status: 401 })),
      );
      return HttpResponse.json({}, { status: 401 });
    }),
  );
  mount();
  await startPreview();
  await screen.findByRole("heading", { name: "Welcome back" });
  expect(screen.queryByTitle("Working app")).toBeNull();
});
it.each(["", "?app=working", "?app=unexpected"])(
  "preserves URL-owned Working/Live selection for %s",
  async (search) => {
    readiness = { workspace: { status: "cold" } };
    mount(search);
    await screen.findByText("Your app is resting");
    expect(
      screen
        .getByRole("link", { name: "Working · Private" })
        .getAttribute("aria-current"),
    ).toBe("page");
    await userEvent.click(screen.getByRole("link", { name: "Live · Public" }));
    await screen.findByText("Not published yet");
    expect(window.location.search).toBe("?app=live");
    window.history.back();
    await screen.findByText("Your app is resting");
    window.history.forward();
    await screen.findByText("Not published yet");
  },
);
it("replaces an authorized old bookmark with only canonical Working and preserves history", async () => {
  readiness = available;
  window.history.replaceState({}, "", "/guide");
  window.history.pushState({}, "", "/old-bookmark");
  mount("/app?app=live&returnTo=https%3A%2F%2Fattacker.invalid#obsolete");
  const frame = await openPreview();
  fireEvent.load(frame);
  await screen.findByText("Ready", { exact: true });
  expect(
    window.location.pathname + window.location.search + window.location.hash,
  ).toBe(`/projects/${id}?app=working`);
  expect(requests).toBe(1);
  expect(screen.getAllByTitle("Working app")).toHaveLength(1);
  expect(
    screen
      .getByRole("link", { name: "Working · Private" })
      .getAttribute("aria-current"),
  ).toBe("page");
  expect(
    screen.queryByRole("link", {
      name: /full size|fullscreen|expand|Back to your app/i,
    }),
  ).toBeNull();
  expect(
    screen.queryByRole("button", { name: /full size|fullscreen|expand/i }),
  ).toBeNull();
  expect(
    screen.queryByRole("link", { name: /private-signed-capability/ }),
  ).toBeNull();
  await userEvent.click(
    screen.getByRole("button", { name: "Set up your agent" }),
  );
  expect(screen.getByTitle("Working app")).toBe(frame);
  expect(requests).toBe(1);
  await userEvent.click(screen.getByRole("link", { name: "Live · Public" }));
  await screen.findByText("Not published yet");
  expect(screen.queryByTitle("Working app")).toBeNull();
  window.history.back();
  await openPreview();
  expect(window.location.pathname + window.location.search).toBe(
    `/projects/${id}?app=working`,
  );
  window.history.back();
  await screen.findByRole("heading", {
    name: "How VibeEasy works",
  });
  expect(window.location.pathname).toBe("/guide");
  expect(screen.queryByTitle("Working app")).toBeNull();
  window.history.forward();
  await openPreview();
  expect(window.location.pathname + window.location.search).toBe(
    `/projects/${id}?app=working`,
  );
});

it.each([403, 404])(
  "keeps denied old bookmarks behind Project access (%s)",
  async (status) => {
    server.use(
      http.get(`/api/projects/${id}`, () => HttpResponse.json({}, { status })),
    );
    mount("/app?app=live");
    await screen.findByRole("alert");
    expect(window.location.pathname).toBe(`/projects/${id}/app`);
    expect(screen.queryByTitle("Working app")).toBeNull();
    expect(reads).toBe(0);
    expect(requests).toBe(0);
  },
);

it("withholds the old bookmark alias while Project authorization is pending", async () => {
  let settle = () => {};
  const pending = new Promise<void>((resolve) => {
    settle = resolve;
  });
  server.use(
    http.get(`/api/projects/${id}`, async () => {
      await pending;
      return HttpResponse.json({}, { status: 403 });
    }),
  );
  try {
    mount("/app");
    await screen.findByText("Loading Project…");
    expect(window.location.pathname).toBe(`/projects/${id}/app`);
    expect(reads).toBe(0);
    expect(requests).toBe(0);
    settle();
    await screen.findByRole("alert");
    expect(window.location.pathname).toBe(`/projects/${id}/app`);
  } finally {
    settle();
  }
});

it("keeps unauthenticated old bookmarks outside private Project reads", async () => {
  let projectReads = 0;
  server.use(
    http.get(`/api/projects/${id}`, () => {
      projectReads++;
      return HttpResponse.json({}, { status: 403 });
    }),
    http.get("/api/identity", () => HttpResponse.json({}, { status: 401 })),
  );
  mount("/app");
  await screen.findByRole("heading", { name: "Welcome back", exact: true });
  expect(screen.queryByTitle("Working app")).toBeNull();
  expect(projectReads).toBe(0);
  expect(reads).toBe(0);
  expect(requests).toBe(0);
});

it("rejects malformed old Project bookmarks before any resource access", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  let projectReads = 0;
  server.use(
    http.get("/api/projects/not-a-project", () => {
      projectReads++;
      return HttpResponse.json({}, { status: 404 });
    }),
  );
  requests = 0;
  reads = 0;
  window.history.replaceState({}, "", "/projects/not-a-project/app");
  render(<App />);
  await screen.findByRole("heading", { name: "This page could not load" });
  expect(window.location.pathname).toBe("/projects/not-a-project/app");
  expect(screen.queryByTitle("Working app")).toBeNull();
  expect(projectReads).toBe(0);
  expect(reads).toBe(0);
  expect(requests).toBe(0);
});

it("resolves archived old bookmarks through the same read-only Project boundary", async () => {
  server.use(
    http.get(`/api/projects/${id}`, () =>
      HttpResponse.json({
        database_enabled: true,
        id,
        object: "project",
        name: "Archived Project",
        slug: "archived",
        created_at: "now",
        updated_at: "now",
        last_activity_at: "now",
        archived_at: "2026-10-01T00:00:00Z",
      }),
    ),
  );
  mount("/app");
  await screen.findByText("Your app is resting");
  expect(screen.getByText("Archived", { exact: true })).toBeTruthy();
  expect(window.location.pathname + window.location.search).toBe(
    `/projects/${id}?app=working`,
  );
  expect(requests).toBe(0);
});

it.each([
  [undefined, "Active", "success"],
  ["2026-10-01T00:00:00Z", "Archived", "neutral"],
])(
  "maps Project lifecycle %s in the overview",
  async (archived_at, label, tone) => {
    server.use(
      http.get(`/api/projects/${id}`, () =>
        HttpResponse.json({
          database_enabled: true,
          id,
          object: "project",
          name: "Overview Project",
          slug: "test",
          created_at: "now",
          updated_at: "now",
          last_activity_at: "now",
          archived_at,
        }),
      ),
    );
    mount();
    const badge = await screen.findByText(label, { exact: true });
    expect(badge.getAttribute("data-slot")).toBe("status-badge");
    expect(badge.getAttribute("data-tone")).toBe(tone);
  },
);

it("shows archived lifecycle beside Project identity with no unsupported actions", async () => {
  server.use(
    http.get(`/api/projects/${id}`, () =>
      HttpResponse.json({
        database_enabled: true,
        id,
        object: "project",
        name: "Archived Project",
        slug: "archived-project",
        created_at: "now",
        updated_at: "now",
        last_activity_at: "now",
        archived_at: "now",
      }),
    ),
  );
  mount();
  const heading = await screen.findByRole("heading", {
    name: "Archived Project",
    level: 1,
  });
  expect(heading.parentElement?.textContent).toContain("Archived");
  expect(screen.getByText("archived-project")).toBeTruthy();
  expect(
    within(screen.getByRole("navigation", { name: "Breadcrumb" }))
      .getByRole("link", { name: "Projects", exact: true })
      .getAttribute("href"),
  ).toBe("/");
  expect(
    screen.queryByRole("button", { name: /Publish|Delete|Duplicate/ }),
  ).toBeNull();
});

it("does not imply lifecycle or readiness while Project and workspace observations are pending", async () => {
  let releaseProject: () => void = () => {};
  let releaseWorkspace: () => void = () => {};
  const projectPending = new Promise<void>((resolve) => {
    releaseProject = resolve;
  });
  const workspacePending = new Promise<void>((resolve) => {
    releaseWorkspace = resolve;
  });
  server.use(
    http.get(`/api/projects/${id}`, async () => {
      await projectPending;
      return HttpResponse.json({
        database_enabled: true,
        id,
        object: "project",
        name: "Loading fixture",
        slug: "loading",
        created_at: "now",
        updated_at: "now",
        last_activity_at: "now",
      });
    }),
    http.get(`/api/projects/${id}/workspace`, async () => {
      await workspacePending;
      return HttpResponse.json({ workspace: { status: "ready" } });
    }),
  );
  window.history.replaceState({}, "", `/projects/${id}`);
  const view = render(<App />);
  try {
    await screen.findByText("Loading Project…");
    expect(screen.queryByText("Active")).toBeNull();
    expect(
      within(screen.getByRole("navigation", { name: "Breadcrumb" })).getByRole(
        "link",
        { name: "Projects", exact: true },
      ),
    ).toBeTruthy();
    releaseProject();
    await screen.findByText("Checking the active workspace…");
    expect(screen.queryByText("Ready")).toBeNull();
    expect(screen.queryByText("Unavailable")).toBeNull();
    releaseWorkspace();
    await screen.findByText("The working app could not be reached.");
  } finally {
    view.unmount();
    releaseProject();
    releaseWorkspace();
  }
});

it("clears an already-loaded frame on an authorization-invalidating read", async () => {
  readiness = available;
  mount();
  fireEvent.load(await openPreview());
  await screen.findByText("Ready", { exact: true });
  server.use(
    http.get(`/api/projects/${id}/workspace`, () => {
      server.use(
        http.get("/api/identity", () => HttpResponse.json({}, { status: 401 })),
      );
      return HttpResponse.json({}, { status: 401 });
    }),
  );
  await refresh();
  await screen.findByRole("heading", { name: "Welcome back" });
  expect(screen.queryByTitle("Working app")).toBeNull();
});

it("retains a healthy frame through a transient failed readiness read", async () => {
  readiness = available;
  mount();
  const frame = await openPreview();
  fireEvent.load(frame);
  await screen.findByText("Ready", { exact: true });
  server.use(
    http.get(`/api/projects/${id}/workspace`, () =>
      HttpResponse.json({}, { status: 503 }),
    ),
  );
  await refresh();
  expect(screen.getByTitle("Working app")).toBe(frame);
  expect(requests).toBe(1);
});

it("inspects first load because an iframe load event can represent a failed navigation", async () => {
  readiness = available;
  mount();
  const frame = await openPreview();
  readiness = connecting;
  fireEvent.load(frame);
  await waitFor(() => expect(screen.queryByTitle("Working app")).toBeNull());
  await screen.findByText("The working app could not be reached.");
  expect(requests).toBe(1);
  readiness = available;
  await refresh();
  const next = await openPreview();
  expect(next).not.toBe(frame);
  fireEvent.load(next);
  await screen.findByText("Ready", { exact: true });
  expect(requests).toBe(2);
});

it("does not duplicate a pending capability during repeated available observations", async () => {
  readiness = available;
  let settle = () => {};
  const pending = new Promise<void>((resolve) => {
    settle = resolve;
  });
  server.use(
    http.post(`/api/projects/${id}/workspace/preview-start`, async () => {
      requests++;
      await pending;
      return HttpResponse.json({ preview_url: url });
    }),
  );
  const view = mount();
  try {
    await startPreview();
    await waitFor(() => expect(requests).toBe(1));
    expect(
      screen
        .getByRole("button", { name: "Starting preview…" })
        .hasAttribute("disabled"),
    ).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Starting preview…" }));
    await refresh();
    await refresh();
    expect(requests).toBe(1);
    settle();
    const frame = await screen.findByTitle("Working app");
    fireEvent.load(frame);
    await screen.findByText("Ready", { exact: true });
    expect(requests).toBe(1);
  } finally {
    settle();
    view.unmount();
  }
});

it("clears a loaded frame after a malformed readiness response", async () => {
  readiness = available;
  mount();
  fireEvent.load(await openPreview());
  await screen.findByText("Ready", { exact: true });
  server.use(
    http.get(`/api/projects/${id}/workspace`, () =>
      HttpResponse.json({ unexpected: "private provider payload" }),
    ),
  );
  await refresh();
  await screen.findByText("The working app could not be reached.");
  expect(screen.queryByTitle("Working app")).toBeNull();
  expect(document.body.textContent).not.toContain("private provider payload");
  expect(requests).toBe(1);
});

function observeHistory(
  development_state: "not_started" | "started" | "unknown",
) {
  server.use(
    http.get(`/api/projects/${id}`, () =>
      HttpResponse.json({
        id,
        object: "project",
        name: "Overview Project",
        slug: "test",
        database_enabled: false,
        development_state,
        created_at: "now",
        updated_at: "now",
        last_activity_at: "now",
      }),
    ),
  );
}

it("makes untouched setup primary without waking compute or claiming connection", async () => {
  observeHistory("not_started");
  mount();
  await screen.findByRole("heading", {
    name: "Start building with your agent",
  });
  expect(
    screen.queryByRole("region", { name: "Working app canvas" }),
  ).toBeNull();
  expect(screen.queryByRole("heading", { name: "Your app" })).toBeNull();
  expect(
    screen.queryByText("Project created. Continue with your assistant."),
  ).toBeNull();
  expect(requests).toBe(0);
  await userEvent.click(
    screen.getByRole("button", { name: "Hide agent setup" }),
  );
  await screen.findByText("Your app is resting");
  expect(requests).toBe(0);
});

it.each(["started", "unknown"] as const)(
  "keeps %s cold Projects in the ordinary workspace with optional help",
  async (history) => {
    observeHistory(history);
    mount();
    await screen.findByText("Your app is resting");
    expect(
      screen.queryByRole("region", { name: "Assistant handoff" }),
    ).toBeNull();
    await userEvent.click(
      screen.getByRole("button", {
        name:
          history === "started"
            ? "Continue in your agent"
            : "Set up your agent",
      }),
    );
    await screen.findByRole("region", { name: "Assistant handoff" });
    expect(
      screen.queryByRole("heading", { name: "Start building with your agent" }),
    ).toBeNull();
    expect(requests).toBe(0);
  },
);

it("retains active guide focus and selection when development starts", async () => {
  observeHistory("not_started");
  mount();
  const choice = await screen.findByRole("radio", { name: "Claude" });
  await userEvent.click(choice);
  choice.focus();
  observeHistory("started");
  fireEvent.click(screen.getByRole("button", { name: "Refresh Project" }));
  await screen.findByText(
    "Development has started. You can finish using these instructions.",
  );
  expect(screen.getByRole("radio", { name: "Claude" })).toBe(choice);
  expect(document.activeElement).toBe(choice);
  expect((choice as HTMLInputElement).checked).toBe(true);
  expect(requests).toBe(0);
});

it("keeps a ready frame through stale fresh history, help and theme interactions", async () => {
  observeHistory("started");
  readiness = available;
  mount();
  const frame = await openPreview();
  fireEvent.load(frame);
  await screen.findByText("Ready", { exact: true });
  const before = reads;
  await userEvent.click(
    screen.getByRole("button", { name: "Continue in your agent" }),
  );
  await userEvent.click(
    screen.getByRole("button", { name: "Hide agent setup" }),
  );
  observeHistory("not_started");
  await userEvent.click(
    screen.getByRole("button", { name: "Refresh Project" }),
  );
  await screen.findByRole("button", { name: "Continue in your agent" });
  document.documentElement.classList.toggle("dark");
  fireEvent(window, new Event("resize"));
  expect(screen.getByTitle("Working app")).toBe(frame);
  expect(requests).toBe(1);
  expect(reads).toBe(before);
});

it("preserves explicit Live for untouched Projects", async () => {
  observeHistory("not_started");
  mount("?app=live");
  await screen.findByText("Not published yet");
  expect(
    screen.queryByRole("region", { name: "Assistant handoff" }),
  ).toBeNull();
  expect(reads).toBe(0);
  expect(requests).toBe(0);
});

it("moves untouched non-interacted setup to ordinary workspace on a fresh started read", async () => {
  observeHistory("not_started");
  mount();
  await screen.findByRole("heading", {
    name: "Start building with your agent",
  });
  observeHistory("started");
  await userEvent.click(
    screen.getByRole("button", { name: "Refresh Project" }),
  );
  await screen.findByText("Your app is resting");
  expect(
    screen.queryByRole("region", { name: "Assistant handoff" }),
  ).toBeNull();
  expect(requests).toBe(0);
});

it("never substitutes first-use help for denied Project data", async () => {
  server.use(
    http.get(`/api/projects/${id}`, () =>
      HttpResponse.json({}, { status: 403 }),
    ),
  );
  mount();
  await screen.findByRole("alert");
  expect(
    screen.queryByRole("region", { name: "Assistant handoff" }),
  ).toBeNull();
  expect(reads).toBe(0);
  expect(requests).toBe(0);
});

it("fences pending startup when the workspace stops and ignores its late success", async () => {
  readiness = available;
  let settle = () => {};
  const pending = new Promise<void>((resolve) => {
    settle = resolve;
  });
  server.use(
    http.post(`/api/projects/${id}/workspace/preview-start`, async () => {
      requests++;
      await pending;
      return HttpResponse.json({ preview_url: url });
    }),
  );
  mount();
  try {
    await startPreview();
    await waitFor(() => expect(requests).toBe(1));
    readiness = { workspace: { status: "stopped" } };
    await refresh();
    await screen.findByText("Your app is resting");
    settle();
    readiness = available;
    await refresh();
    await screen.findByText("Available", { exact: true });
    expect(screen.queryByTitle("Working app")).toBeNull();
    expect(requests).toBe(1);
  } finally {
    settle();
  }
});

it("inspects a server refusal after availability expires without waking or replaying", async () => {
  readiness = available;
  server.use(
    http.post(`/api/projects/${id}/workspace/preview-start`, () => {
      requests++;
      readiness = { workspace: { status: "cold" } };
      return HttpResponse.json({}, { status: 503 });
    }),
  );
  mount();
  await startPreview();
  await screen.findByText("Your app is resting");
  await refresh();
  expect(screen.queryByTitle("Working app")).toBeNull();
  expect(screen.queryByRole("button", { name: "Start preview" })).toBeNull();
  expect(requests).toBe(1);
});

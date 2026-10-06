import { focusManager } from "@tanstack/react-query";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { buildPreviewHost, newId } from "@vibeeasy/contracts";
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { App } from "@/app/app";
import { previewCoordinates } from "@/lib/env";

const id = newId("project");
const host = buildPreviewHost(id, previewCoordinates.baseHost, "prj-");
const url = `https://${host}/s/private-signed-capability`;
const server = setupServer(
  http.get("/api/identity", () =>
    HttpResponse.json({ authenticated: true, accountScope: "a".repeat(64) }),
  ),
  http.get(`/api/projects/${id}`, () =>
    HttpResponse.json({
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
  http.get(`/api/projects/${id}/workspace`, () =>
    HttpResponse.json({
      workspace: { status: "ready" },
    }),
  ),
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
afterAll(() => server.close());
function mount() {
  window.history.replaceState({}, "", `/projects/${id}`);
  render(<App />);
}
it.each(["minimal", "extra-fields"])(
  "observes and opens a fresh preview with %s server results",
  async (version) => {
    let requests = 0;
    const store = vi.spyOn(Storage.prototype, "setItem");
    server.use(
      http.get(`/api/projects/${id}/workspace`, () =>
        HttpResponse.json({
          workspace: {
            status: "ready",
            ...(version === "extra-fields"
              ? { workspace_id: "hidden-workspace-id" }
              : {}),
          },
        }),
      ),
      http.post(`/api/projects/${id}/workspace/preview-url`, () => {
        requests++;
        return HttpResponse.json({
          preview_url: url,
          ...(version === "extra-fields"
            ? { workspace_id: "hidden-workspace-id" }
            : {}),
        });
      }),
    );
    mount();
    await screen.findByText(/working app is ready/);
    expect(requests).toBe(0);
    expect(screen.getByRole("heading", { name: "Your app" })).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Working · Private" })
        .getAttribute("aria-current"),
    ).toBe("page");
    expect(screen.getByText("Private", { exact: true })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Copy|Share/ })).toBeNull();
    expect(document.body.textContent).not.toMatch(
      /Preview|Development|Production|Checkpoint|HMR/,
    );
    expect(screen.getByRole("link", { name: "Getting started" })).toBeTruthy();
    await userEvent.click(
      screen.getByRole("button", { name: "Open working app" }),
    );
    const frame = await screen.findByTitle("Working app");
    expect(frame.getAttribute("src")).toBe(url);
    expect(frame.getAttribute("sandbox")).toBe(
      "allow-scripts allow-same-origin allow-forms",
    );
    expect(frame.getAttribute("referrerpolicy")).toBe("no-referrer");
    expect(frame.getAttribute("allow")).toContain("fullscreen 'none'");
    expect(document.querySelector(`a[href="${url}"]`)).toBeNull();
    expect(store).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toContain(
      "private-signed-capability",
    );
    expect(document.body.textContent).not.toContain("hidden-workspace-id");
    await userEvent.click(
      screen.getByRole("button", { name: "Close working app" }),
    );
    expect(screen.queryByTitle("Working app")).toBeNull();
    await userEvent.click(
      screen.getByRole("button", { name: "Open working app" }),
    );
    await waitFor(() => expect(requests).toBe(2));
  },
);

it.each([
  "https://attacker.invalid/s/private",
  `https://${host}/s/private?copy=1`,
  `https://${host}/s/private#fragment`,
  `https://${buildPreviewHost(newId("project"), previewCoordinates.baseHost, "prj-")}/s/private`,
  "not a url",
])(
  "rejects malformed/wrong-origin capabilities before mounting the viewer: %s",
  async (preview_url) => {
    server.use(
      http.post(`/api/projects/${id}/workspace/preview-url`, () =>
        HttpResponse.json({
          preview_url,
        }),
      ),
    );
    mount();
    await screen.findByRole("heading", { name: "Overview Project" });
    await userEvent.click(
      screen.getByRole("button", { name: "Open working app" }),
    );
    await screen.findByRole("alert");
    expect(screen.queryByTitle("Working app")).toBeNull();
    expect(
      screen.getByRole("heading", { name: "Overview Project" }),
    ).toBeTruthy();
  },
);

it("discards a pending capability on route teardown", async () => {
  let release: (() => void) | undefined;
  server.use(
    http.post(`/api/projects/${id}/workspace/preview-url`, async () => {
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return HttpResponse.json({ preview_url: url });
    }),
  );
  mount();
  await screen.findByText("Ready", { exact: true });
  await userEvent.click(
    screen.getByRole("button", { name: "Open working app" }),
  );
  await waitFor(() => expect(release).toBeTypeOf("function"));
  expect(
    screen
      .getByRole("button", { name: "Opening working app…" })
      .hasAttribute("disabled"),
  ).toBe(true);
  await userEvent.click(screen.getByRole("link", { name: "Getting started" }));
  await screen.findByRole("heading", { name: "Getting started" });
  release?.();
  expect(screen.queryByTitle("Working app")).toBeNull();
});

it.each([
  ["ready", "Ready", "success"],
  ["cold", "Asleep", "neutral"],
  ["stopped", "Stopped", "neutral"],
  ["future-state", "Unavailable", "danger"],
  ["query-error", "Unavailable", "danger"],
])("renders safe development status for %s", async (status, label, tone) => {
  server.use(
    http.get(`/api/projects/${id}/workspace`, () =>
      status === "query-error"
        ? HttpResponse.json({}, { status: 503 })
        : HttpResponse.json({ workspace: { status } }),
    ),
  );
  mount();
  const badge = await screen.findByText(label, { exact: true });
  expect(badge.getAttribute("data-slot")).toBe("status-badge");
  expect(badge.getAttribute("data-tone")).toBe(tone);
  if (tone === "danger") {
    await screen.findByRole("alert");
    expect(screen.getByText(/Working app status is unavailable/)).toBeTruthy();
    expect(document.body.textContent).not.toContain(status);
  }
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

it("does not replay a lost capability response and offers authoritative inspection", async () => {
  let calls = 0;
  server.use(
    http.post(`/api/projects/${id}/workspace/preview-url`, () => {
      calls++;
      return HttpResponse.error();
    }),
  );
  mount();
  await screen.findByRole("heading", { name: "Overview Project" });
  await userEvent.click(
    screen.getByRole("button", { name: "Open working app" }),
  );
  await screen.findByText(/Working app access could not be confirmed/);
  expect(calls).toBe(1);
  expect(screen.queryByTitle("Working app")).toBeNull();
  await userEvent.click(
    screen.getByRole("button", {
      name: "Refresh working app status before retrying",
    }),
  );
  expect(calls).toBe(1);
});

it("discards unauthorized viewer state and returns to the shell's expired-session flow", async () => {
  server.use(
    http.post(`/api/projects/${id}/workspace/preview-url`, () => {
      server.use(
        http.get("/api/identity", () => HttpResponse.json({}, { status: 401 })),
      );
      return HttpResponse.json({}, { status: 401 });
    }),
  );
  mount();
  await screen.findByRole("heading", { name: "Overview Project" });
  await userEvent.click(
    screen.getByRole("button", { name: "Open working app" }),
  );
  await screen.findByRole("heading", { name: "Welcome back" });
  expect(screen.queryByTitle("Working app")).toBeNull();
});

it("shows archived lifecycle beside Project identity with no unsupported actions", async () => {
  server.use(
    http.get(`/api/projects/${id}`, () =>
      HttpResponse.json({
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
    await screen.findByText("Loading working app status…");
    expect(screen.queryByText("Ready")).toBeNull();
    expect(screen.queryByText("Unavailable")).toBeNull();
    releaseWorkspace();
    await screen.findByText("Ready", { exact: true });
  } finally {
    view.unmount();
    releaseProject();
    releaseWorkspace();
  }
});

it.each(["cold", "stopped", "unavailable"])(
  "makes preview unavailable for %s and cannot mount a viewer or request startup",
  async (status) => {
    let requests = 0;
    server.use(
      http.get(`/api/projects/${id}/workspace`, () =>
        status === "unavailable"
          ? HttpResponse.json({}, { status: 503 })
          : HttpResponse.json({ workspace: { status } }),
      ),
      http.post(`/api/projects/${id}/workspace/preview-url`, () => {
        requests++;
        return HttpResponse.json({ preview_url: url });
      }),
      http.post(`/api/projects/${id}/workspace/ensure`, () => {
        throw new Error("Dashboard must never start development");
      }),
    );
    mount();
    if (status === "unavailable") await screen.findByRole("alert");
    else
      await screen.findByText(status === "cold" ? "Asleep" : "Stopped", {
        exact: true,
      });
    const button = screen.getByRole("button", { name: "Open working app" });
    expect(button.hasAttribute("disabled")).toBe(true);
    await userEvent.click(button);
    button.focus();
    expect(document.activeElement).not.toBe(button);
    await userEvent.keyboard("{Enter}");
    expect(screen.queryByTitle("Working app")).toBeNull();
    expect(requests).toBe(0);
    expect(
      screen.getByText(
        /working app is available while your assistant is working/,
      ),
    ).toBeTruthy();
  },
);

it("refreshes stale ready state after server rejection without starting development", async () => {
  let status = "ready";
  let requests = 0;
  server.use(
    http.get(`/api/projects/${id}/workspace`, () =>
      HttpResponse.json({ workspace: { status } }),
    ),
    http.post(`/api/projects/${id}/workspace/preview-url`, () => {
      requests++;
      status = "cold";
      return HttpResponse.json({}, { status: 503 });
    }),
    http.post(`/api/projects/${id}/workspace/ensure`, () => {
      throw new Error("No ensure fallback");
    }),
  );
  mount();
  await screen.findByText("Ready", { exact: true });
  const button = screen.getByRole("button", { name: "Open working app" });
  button.focus();
  await userEvent.keyboard("{Enter}");
  await screen.findByText("Asleep", { exact: true });
  expect(button.hasAttribute("disabled")).toBe(true);
  expect(screen.queryByTitle("Working app")).toBeNull();
  expect(requests).toBe(1);
});

it("discards a pending preview capability on account scope replacement", async () => {
  let release: (() => void) | undefined;
  server.use(
    http.post(`/api/projects/${id}/workspace/preview-url`, async () => {
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return HttpResponse.json({ preview_url: url });
    }),
  );
  mount();
  await screen.findByText("Ready", { exact: true });
  await userEvent.click(
    screen.getByRole("button", { name: "Open working app" }),
  );
  await waitFor(() => expect(release).toBeTypeOf("function"));
  server.use(
    http.get("/api/identity", () =>
      HttpResponse.json({ authenticated: true, accountScope: "b".repeat(64) }),
    ),
  );
  focusManager.setFocused(false);
  focusManager.setFocused(true);
  await waitFor(() =>
    expect(
      screen.queryByRole("button", { name: "Opening working app…" }),
    ).toBeNull(),
  );
  release?.();
});

it("closes a pending preview when navigating directly to a cached Project", async () => {
  const other = newId("project");
  let settle = () => {};
  let requested = false;
  const pending = new Promise<void>((resolve) => {
    settle = resolve;
  });
  server.use(
    http.get(`/api/projects/${other}`, () =>
      HttpResponse.json({
        id: other,
        object: "project",
        name: "Cached Project",
        slug: "cached",
        created_at: "now",
        updated_at: "now",
        last_activity_at: "now",
      }),
    ),
    http.get(`/api/projects/${other}/workspace`, () =>
      HttpResponse.json({ workspace: { status: "ready" } }),
    ),
    http.get(`/api/projects/${other}/production`, () =>
      HttpResponse.json({
        object: "production",
        project_id: other,
        production_url: null,
        current: null,
        desired: null,
        latest: null,
      }),
    ),
    http.post(`/api/projects/${id}/workspace/preview-url`, async () => {
      requested = true;
      await pending;
      return HttpResponse.json({ preview_url: url });
    }),
  );
  mount();
  try {
    await screen.findByText("Ready", { exact: true });
    window.history.pushState({}, "", `/projects/${other}`);
    window.dispatchEvent(new PopStateEvent("popstate"));
    await screen.findByRole("heading", { name: "Cached Project" });
    await screen.findByText("Ready", { exact: true });
    window.history.back();
    await screen.findByRole("heading", { name: "Overview Project" });
    await userEvent.click(
      screen.getByRole("button", { name: "Open working app" }),
    );
    await waitFor(() => expect(requested).toBe(true));
    window.history.forward();
    await screen.findByRole("heading", { name: "Cached Project" });
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Opening working app…" }),
      ).toBeNull(),
    );
    settle();
  } finally {
    settle();
  }
});

it.each(["", "?app=working", "?app=unexpected"])(
  "defaults safely to Working from %s and preserves URL-owned navigation",
  async (search) => {
    window.history.replaceState({}, "", `/projects/${id}${search}`);
    render(<App />);
    await screen.findByText("Ready", { exact: true });
    const working = screen.getByRole("link", { name: "Working · Private" });
    expect(working.getAttribute("aria-current")).toBe("page");
    expect(
      screen.getByRole("region", { name: "Working app canvas" }),
    ).toBeTruthy();
    await userEvent.click(screen.getByRole("link", { name: "Live · Public" }));
    await screen.findByText("Not published yet");
    expect(window.location.search).toBe("?app=live");
    expect(
      screen
        .getByRole("link", { name: "Overview", exact: true })
        .getAttribute("aria-current"),
    ).toBe("page");
    expect(
      screen.queryByRole("button", { name: "Open working app" }),
    ).toBeNull();
    window.history.back();
    await screen.findByText("Ready", { exact: true });
    expect(working.getAttribute("aria-current")).toBe("page");
    window.history.forward();
    await screen.findByText("Not published yet");
    expect(
      screen
        .getByRole("link", { name: "Live · Public" })
        .getAttribute("aria-current"),
    ).toBe("page");
  },
);

it("opens full size inside the private dashboard with the same secure viewer", async () => {
  let calls = 0;
  server.use(
    http.post(`/api/projects/${id}/workspace/preview-url`, () => {
      calls++;
      return HttpResponse.json({ preview_url: url });
    }),
  );
  mount();
  await screen.findByText("Ready", { exact: true });
  const fullSize = screen.getByRole("link", { name: "Open full size" });
  expect(fullSize.getAttribute("href")).toBe(`/projects/${id}/app`);
  await userEvent.click(fullSize);
  expect(window.location.pathname).toBe(`/projects/${id}/app`);
  await screen.findByText("Private", { exact: true });
  expect(
    screen.getByRole("heading", { name: "Overview Project" }),
  ).toBeTruthy();
  await userEvent.click(
    screen.getByRole("button", { name: "Open working app" }),
  );
  const frame = await screen.findByTitle("Working app");
  expect(frame.getAttribute("src")).toBe(url);
  expect(frame.getAttribute("sandbox")).toBe(
    "allow-scripts allow-same-origin allow-forms",
  );
  expect(document.body.textContent).not.toContain("private-signed-capability");
  expect(screen.queryByRole("button", { name: /Copy|Share/ })).toBeNull();
  await userEvent.click(screen.getByRole("link", { name: "Back to your app" }));
  await screen.findByRole("link", { name: "Working · Private" });
  expect(screen.queryByTitle("Working app")).toBeNull();
  expect(calls).toBe(1);
});

it("discards a pending Working capability when selecting Live", async () => {
  let settle = () => {};
  let requested = false;
  const pending = new Promise<void>((resolve) => {
    settle = resolve;
  });
  server.use(
    http.post(`/api/projects/${id}/workspace/preview-url`, async () => {
      requested = true;
      await pending;
      return HttpResponse.json({ preview_url: url });
    }),
  );
  mount();
  try {
    await screen.findByText("Ready", { exact: true });
    await userEvent.click(
      screen.getByRole("button", { name: "Open working app" }),
    );
    await waitFor(() => expect(requested).toBe(true));
    await userEvent.click(screen.getByRole("link", { name: "Live · Public" }));
    await screen.findByText("Not published yet");
    settle();
    expect(screen.queryByTitle("Working app")).toBeNull();
    await userEvent.click(
      screen.getByRole("link", { name: "Working · Private" }),
    );
    await screen.findByText("Ready", { exact: true });
    expect(screen.queryByTitle("Working app")).toBeNull();
  } finally {
    settle();
  }
});

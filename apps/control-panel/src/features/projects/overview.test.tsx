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
function tab() {
  const target = {
    document: document.implementation.createHTMLDocument(),
    opener: window,
    closed: false,
    close: vi.fn(),
    location: { replace: vi.fn() },
  };
  vi.spyOn(window, "open").mockReturnValue(target as unknown as Window);
  return target;
}

it.each(["minimal", "extra-fields"])(
  "observes and opens a fresh preview with %s server results",
  async (version) => {
    let requests = 0;
    const target = tab();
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
        expect(target.opener).toBeNull();
        return HttpResponse.json({
          preview_url: url,
          ...(version === "extra-fields"
            ? { workspace_id: "hidden-workspace-id" }
            : {}),
        });
      }),
    );
    mount();
    await screen.findByText(/workspace is ready/);
    expect(requests).toBe(0);
    expect(screen.getByText(/No production release yet/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Getting started" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Open Preview" }));
    await waitFor(() =>
      expect(target.location.replace).toHaveBeenCalledWith(url),
    );
    expect(window.open).toHaveBeenCalledWith("about:blank", "_blank");
    expect(store).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toContain(
      "private-signed-capability",
    );
    expect(document.body.textContent).not.toContain("hidden-workspace-id");
    await userEvent.click(screen.getByRole("button", { name: "Open Preview" }));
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
  "rejects malformed/wrong-origin capabilities and closes its tab: %s",
  async (preview_url) => {
    const target = tab();
    server.use(
      http.post(`/api/projects/${id}/workspace/preview-url`, () =>
        HttpResponse.json({
          preview_url,
        }),
      ),
    );
    mount();
    await screen.findByRole("heading", { name: "Overview Project" });
    await userEvent.click(screen.getByRole("button", { name: "Open Preview" }));
    await screen.findByRole("alert");
    expect(target.close).toHaveBeenCalled();
    expect(target.location.replace).not.toHaveBeenCalled();
    expect(
      screen.getByRole("heading", { name: "Overview Project" }),
    ).toBeTruthy();
  },
);

it("does not request a capability when the browser blocks the tab", async () => {
  vi.spyOn(window, "open").mockReturnValue(null);
  mount();
  await screen.findByRole("heading", { name: "Overview Project" });
  await userEvent.click(screen.getByRole("button", { name: "Open Preview" }));
  await screen.findByText(/Allow new tabs/);
});

it("shows navigation progress in the isolated tab until the preview is ready", async () => {
  const target = tab();
  let release: () => void = () => {};
  const startup = new Promise<void>((resolve) => {
    release = resolve;
  });
  server.use(
    http.post(`/api/projects/${id}/workspace/preview-url`, async () => {
      await startup;
      return HttpResponse.json({
        preview_url: url,
      });
    }),
  );
  mount();
  try {
    await screen.findByRole("heading", { name: "Overview Project" });
    await userEvent.click(screen.getByRole("button", { name: "Open Preview" }));
    expect(target.document.title).toBe("Opening preview · VibeEasy");
    expect(target.document.body.textContent).toContain("Opening your preview…");
    expect(target.document.body.textContent).toContain(
      "Checking development availability",
    );
    expect(target.opener).toBeNull();
    expect(target.location.replace).not.toHaveBeenCalled();
    expect(target.document.documentElement.innerHTML).not.toContain(
      "private-signed-capability",
    );
    release();
    await waitFor(() =>
      expect(target.location.replace).toHaveBeenCalledWith(url),
    );
  } finally {
    release();
  }
});

it("discards a late capability on route departure and cancels the browser wait", async () => {
  let release: (() => void) | undefined;
  const target = tab();
  server.use(
    http.post(`/api/projects/${id}/workspace/preview-url`, async () => {
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return HttpResponse.json({
        preview_url: url,
      });
    }),
  );
  mount();
  await screen.findByRole("heading", { name: "Overview Project" });
  await userEvent.click(screen.getByRole("button", { name: "Open Preview" }));
  await waitFor(() => expect(release).toBeTypeOf("function"));
  await userEvent.click(screen.getByRole("link", { name: "Getting started" }));
  await screen.findByRole("heading", { name: "Getting started" });
  release?.();
  expect(target.close).toHaveBeenCalled();
  expect(target.location.replace).not.toHaveBeenCalled();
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
    expect(screen.getByText(/Development status is unavailable/)).toBeTruthy();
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

it("closes a failed navigation without leaking the capability or losing the Project", async () => {
  const target = tab();
  target.location.replace.mockImplementation(() => {
    throw new Error("navigation failed");
  });
  server.use(
    http.post(`/api/projects/${id}/workspace/preview-url`, () =>
      HttpResponse.json({
        preview_url: url,
      }),
    ),
  );
  mount();
  await screen.findByRole("heading", { name: "Overview Project" });
  await userEvent.click(screen.getByRole("button", { name: "Open Preview" }));
  await screen.findByRole("alert");
  expect(target.close).toHaveBeenCalled();
  expect(document.body.textContent).not.toContain("private-signed-capability");
});

it("does not replay a lost capability response and offers authoritative inspection", async () => {
  let calls = 0;
  const target = tab();
  server.use(
    http.post(`/api/projects/${id}/workspace/preview-url`, () => {
      calls++;
      return HttpResponse.error();
    }),
  );
  mount();
  await screen.findByRole("heading", { name: "Overview Project" });
  await userEvent.click(screen.getByRole("button", { name: "Open Preview" }));
  await screen.findByText(/Preview access could not be confirmed/);
  expect(calls).toBe(1);
  expect(target.close).toHaveBeenCalled();
  await userEvent.click(
    screen.getByRole("button", {
      name: "Refresh development status before retrying",
    }),
  );
  expect(calls).toBe(1);
});

it("closes an unauthorized preview tab and returns to the shell's expired-session flow", async () => {
  const target = tab();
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
  await userEvent.click(screen.getByRole("button", { name: "Open Preview" }));
  await screen.findByRole("heading", { name: "Welcome back" });
  expect(target.close).toHaveBeenCalled();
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
    await screen.findByText("Loading development status…");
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
  "makes preview unavailable for %s and cannot open a tab or request startup",
  async (status) => {
    const target = tab();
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
    const button = screen.getByRole("button", { name: "Open Preview" });
    expect(button.hasAttribute("disabled")).toBe(true);
    await userEvent.click(button);
    button.focus();
    expect(document.activeElement).not.toBe(button);
    await userEvent.keyboard("{Enter}");
    expect(window.open).not.toHaveBeenCalled();
    expect(requests).toBe(0);
    expect(target.location.replace).not.toHaveBeenCalled();
    expect(
      screen.getByText(/Preview is available when development is ready/),
    ).toBeTruthy();
  },
);

it("refreshes stale ready state after server rejection without starting development", async () => {
  const target = tab();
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
  const button = screen.getByRole("button", { name: "Open Preview" });
  button.focus();
  await userEvent.keyboard("{Enter}");
  await screen.findByText("Asleep", { exact: true });
  expect(button.hasAttribute("disabled")).toBe(true);
  expect(target.close).toHaveBeenCalled();
  expect(target.location.replace).not.toHaveBeenCalled();
  expect(requests).toBe(1);
});

it("discards a pending preview capability on account scope replacement", async () => {
  const target = tab();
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
  await userEvent.click(screen.getByRole("button", { name: "Open Preview" }));
  await waitFor(() => expect(release).toBeTypeOf("function"));
  server.use(
    http.get("/api/identity", () =>
      HttpResponse.json({ authenticated: true, accountScope: "b".repeat(64) }),
    ),
  );
  focusManager.setFocused(false);
  focusManager.setFocused(true);
  await waitFor(() => expect(target.close).toHaveBeenCalled());
  release?.();
  expect(target.location.replace).not.toHaveBeenCalled();
});

it("closes a pending preview when navigating directly to a cached Project", async () => {
  const other = newId("project");
  const target = tab();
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
    await userEvent.click(screen.getByRole("button", { name: "Open Preview" }));
    await waitFor(() => expect(requested).toBe(true));
    window.history.forward();
    await screen.findByRole("heading", { name: "Cached Project" });
    await waitFor(() => expect(target.close).toHaveBeenCalled());
    settle();
    expect(target.location.replace).not.toHaveBeenCalled();
  } finally {
    settle();
  }
});

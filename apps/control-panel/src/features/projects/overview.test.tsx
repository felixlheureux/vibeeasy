import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { buildPreviewHost, newId } from "@vibeeasy/contracts";
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { App } from "@/app/app";
import { previewCoordinates } from "@/lib/env";

const id = newId("project");
const host = buildPreviewHost(id, previewCoordinates.baseHost, "p-");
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
  http.get(`/api/projects/${id}/workspace`, () =>
    HttpResponse.json({
      workspace: { status: "cold" },
    }),
  ),
);
beforeAll(() => {
  window.scrollTo = () => {};
  server.listen({ onUnhandledRequest: "error" });
});
afterEach(() => {
  cleanup();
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

it.each(["current", "older"])(
  "observes and opens a fresh preview with %s server results",
  async (version) => {
    let starts = 0;
    const target = tab();
    const store = vi.spyOn(Storage.prototype, "setItem");
    server.use(
      http.get(`/api/projects/${id}/workspace`, () =>
        HttpResponse.json({
          workspace: {
            status: "cold",
            ...(version === "older"
              ? { workspace_id: "hidden-workspace-id" }
              : {}),
          },
        }),
      ),
      http.post(`/api/projects/${id}/workspace/ensure`, () => {
        starts++;
        expect(target.opener).toBeNull();
        return HttpResponse.json({
          workspace: {
            status: "ready",
            ...(version === "older"
              ? { workspace_id: "hidden-workspace-id" }
              : {}),
          },
          preview_url: url,
        });
      }),
    );
    mount();
    await screen.findByText(/workspace is asleep/);
    expect(starts).toBe(0);
    expect(screen.getByText(/Production status is unavailable/)).toBeTruthy();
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
    await waitFor(() => expect(starts).toBe(2));
  },
);

it.each([
  "https://attacker.invalid/s/private",
  `https://${host}/s/private?copy=1`,
  `https://${host}/s/private#fragment`,
  `https://${buildPreviewHost(newId("project"), previewCoordinates.baseHost, "p-")}/s/private`,
  "not a url",
])(
  "rejects malformed/wrong-origin capabilities and closes its tab: %s",
  async (preview_url) => {
    const target = tab();
    server.use(
      http.post(`/api/projects/${id}/workspace/ensure`, () =>
        HttpResponse.json({
          workspace: { status: "ready" },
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

it("shows startup progress in the isolated tab until the preview is ready", async () => {
  const target = tab();
  let release: () => void = () => {};
  const startup = new Promise<void>((resolve) => {
    release = resolve;
  });
  server.use(
    http.post(`/api/projects/${id}/workspace/ensure`, async () => {
      await startup;
      return HttpResponse.json({
        workspace: { status: "ready" },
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
      "Starting your development workspace",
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
    http.post(`/api/projects/${id}/workspace/ensure`, async () => {
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return HttpResponse.json({
        workspace: { status: "ready" },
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

it.each(["ready", "stopped", "future-state"])(
  "renders safe development status for %s",
  async (status) => {
    server.use(
      http.get(`/api/projects/${id}/workspace`, () =>
        HttpResponse.json({ workspace: { status } }),
      ),
    );
    mount();
    if (status === "future-state") {
      await screen.findByRole("alert");
      expect(screen.getByText("Unavailable", { exact: true })).toBeTruthy();
      expect(
        screen.getByText(/Development status is unavailable/),
      ).toBeTruthy();
      expect(document.body.textContent).not.toContain(status);
    } else {
      await screen.findByText(new RegExp(`workspace is ${status}`));
      expect(
        screen.getByText(status === "ready" ? "Ready" : "Stopped", {
          exact: true,
        }),
      ).toBeTruthy();
    }
  },
);

it("closes a failed navigation without leaking the capability or losing the Project", async () => {
  const target = tab();
  target.location.replace.mockImplementation(() => {
    throw new Error("navigation failed");
  });
  server.use(
    http.post(`/api/projects/${id}/workspace/ensure`, () =>
      HttpResponse.json({
        workspace: { status: "ready" },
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

it("does not replay a lost ensure response and offers authoritative inspection", async () => {
  let calls = 0;
  const target = tab();
  server.use(
    http.post(`/api/projects/${id}/workspace/ensure`, () => {
      calls++;
      return HttpResponse.error();
    }),
  );
  mount();
  await screen.findByRole("heading", { name: "Overview Project" });
  await userEvent.click(screen.getByRole("button", { name: "Open Preview" }));
  await screen.findByText(/startup may have continued/);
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
    http.post(`/api/projects/${id}/workspace/ensure`, () => {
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
    screen.getByRole("link", { name: "All Projects" }).getAttribute("href"),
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
    expect(screen.getByRole("link", { name: "All Projects" })).toBeTruthy();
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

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
import { newId, type WorkspaceEnsureResult } from "@vibeeasy/contracts";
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

const id = newId("project");
let readiness: WorkspaceEnsureResult;
function statusWire(value: WorkspaceEnsureResult) {
  const unknown = value.workspace.status === "unknown";
  return {
    ...value,
    compute: {
      status: unknown
        ? "unknown"
        : value.workspace.status === "cold"
          ? "cold"
          : "available",
    },
    source: {
      status: unknown
        ? "unknown"
        : value.workspace.status === "ready"
          ? "ready"
          : "cold",
    },
    semantic_process: { status: unknown ? "unknown" : "not_running" },
    command: { status: unknown ? "unknown" : "idle" },
    observed_at: 123,
  };
}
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
    return HttpResponse.json(statusWire(readiness));
  }),
  http.post("/api/projects/:id/*", () => {
    requests++;
    return HttpResponse.json({}, { status: 500 });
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
  readiness = {
    workspace: { status: "cold" },
    development_process: { status: "not_running" },
  };
  requests = 0;
  reads = 0;
});
afterAll(() => server.close());
function mount(search = "") {
  window.history.replaceState({}, "", `/projects/${id}${search}`);
  return render(<App />);
}
async function refresh() {
  await userEvent.click(
    screen.getByRole("button", { name: "Refresh workspace status" }),
  );
}
it("shows an unknown workspace without suggesting it is asleep", async () => {
  readiness = {
    workspace: { status: "unknown" },
    development_process: {
      status: "unknown",
      reason: "role_supervisor_command_unknown",
    },
  };
  mount();
  await screen.findByText(
    "Workspace observation is unavailable. Source and process state have not been confirmed.",
  );
  expect(screen.getByText("Unknown", { exact: true })).toBeTruthy();
  expect(screen.queryByText("Asleep", { exact: true })).toBeNull();
});
it.each(["", "?app=working", "?app=unexpected"])(
  "preserves URL-owned Working/Live selection for %s",
  async (search) => {
    readiness = {
      workspace: { status: "cold" },
      development_process: { status: "not_running" },
    };
    mount(search);
    await screen.findByText(/Your workspace is asleep/);
    expect(
      screen
        .getByRole("link", { name: "Working · Private" })
        .getAttribute("aria-current"),
    ).toBe("page");
    await userEvent.click(screen.getByRole("link", { name: "Live · Public" }));
    await screen.findByText("Not published yet");
    expect(window.location.search).toBe("?app=live");
    window.history.back();
    await screen.findByText(/Your workspace is asleep/);
    window.history.forward();
    await screen.findByText("Not published yet");
  },
);

it("shows Active status in the overview", async () => {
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
      }),
    ),
  );
  mount();
  const badge = await screen.findByText("Active", { exact: true });
  expect(badge.getAttribute("data-slot")).toBe("status-badge");
  expect(badge.getAttribute("data-tone")).toBe("success");
});

it("shows lifecycle beside Project identity with no unsupported actions", async () => {
  server.use(
    http.get(`/api/projects/${id}`, () =>
      HttpResponse.json({
        database_enabled: true,
        id,
        object: "project",
        name: "Selected Project",
        slug: "selected-project",
        created_at: "now",
        updated_at: "now",
        last_activity_at: "now",
      }),
    ),
  );
  mount();
  const heading = await screen.findByRole("heading", {
    name: "Selected Project",
    level: 1,
  });
  expect(heading.parentElement?.textContent).toContain("Active");
  expect(screen.getByText("selected-project")).toBeTruthy();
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
      return HttpResponse.json(
        statusWire({
          workspace: { status: "ready" },
          development_process: { status: "not_running" },
        }),
      );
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
    await screen.findByText("Checking the workspace…");
    expect(screen.queryByText("Ready")).toBeNull();
    expect(screen.queryByText("Unavailable")).toBeNull();
    releaseWorkspace();
    await screen.findByText("Workspace active");
  } finally {
    view.unmount();
    releaseProject();
    releaseWorkspace();
  }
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
  await screen.findByText(/Your workspace is asleep/);
  expect(requests).toBe(0);
});

it.each(["started", "unknown"] as const)(
  "keeps %s cold Projects in the ordinary workspace with optional help",
  async (history) => {
    observeHistory(history);
    mount();
    await screen.findByText(/Your workspace is asleep/);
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
  await screen.findByText(/Your workspace is asleep/);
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

it.each(["ready", "cold", "stopped"] as const)(
  "observes %s without iframe, preview control, process start or publication",
  async (status) => {
    readiness = {
      workspace: { status },
      development_process: { status: "running" },
    };
    mount();
    const summary = await screen.findByRole("region", {
      name: "Development workspace",
    });
    await waitFor(() =>
      expect(within(summary).queryByText("Checking")).toBeNull(),
    );
    expect(
      within(summary)
        .getByRole("link", { name: "Source code" })
        .getAttribute("href"),
    ).toBe(`/projects/${id}/code`);
    await refresh();
    focusManager.setFocused(true);
    await waitFor(() => expect(reads).toBeGreaterThan(1));
    expect(document.querySelector("iframe")).toBeNull();
    expect(
      screen.queryByRole("button", {
        name: /Start preview|Start workspace|Save|Deploy/,
      }),
    ).toBeNull();
    expect(requests).toBe(0);
  },
);
it("keeps failed observation unknown and recovers through an explicit read", async () => {
  mount();
  await screen.findByText(/Your workspace is asleep/);
  server.use(
    http.get(`/api/projects/${id}/workspace`, () =>
      HttpResponse.json({}, { status: 503 }),
    ),
  );
  await refresh();
  await screen.findByText("Workspace state could not be confirmed.");
  expect(screen.queryByText("Asleep", { exact: true })).toBeNull();
  expect(requests).toBe(0);
  readiness = {
    workspace: { status: "ready" },
    development_process: { status: "not_running" },
  };
  server.use(
    http.get(`/api/projects/${id}/workspace`, () =>
      HttpResponse.json(statusWire(readiness)),
    ),
  );
  await userEvent.click(
    screen.getByRole("button", { name: "Refresh workspace status" }),
  );
  await screen.findByText("Workspace active");
  expect(requests).toBe(0);
});
it.each(["live", "project", "account"] as const)(
  "drops a detached workspace result on %s replacement",
  async (replacement) => {
    let release = () => {};
    let signal: AbortSignal | null | undefined;
    const originalFetch = globalThis.fetch;
    vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
      if (String(input).endsWith(`/projects/${id}/workspace`))
        signal ??= init?.signal;
      return originalFetch(input, init);
    });
    let entered = false;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get(`/api/projects/${id}/workspace`, async () => {
        entered = true;

        await pending;
        return HttpResponse.json(
          statusWire({
            workspace: { status: "ready" },
            development_process: { status: "not_running" },
          }),
        );
      }),
    );
    const view = mount();
    try {
      await screen.findByText("Checking the workspace…");
      await waitFor(() => expect(entered).toBe(true));
      if (replacement === "live") {
        await userEvent.click(
          screen.getByRole("link", { name: "Live · Public" }),
        );
        await screen.findByText("Not published yet");
      } else if (replacement === "project") {
        const other = newId("project");
        server.use(
          http.get(`/api/projects/${other}`, () =>
            HttpResponse.json({
              id: other,
              object: "project",
              name: "Other Project",
              slug: "other",
              database_enabled: false,
              created_at: "now",
              updated_at: "now",
              last_activity_at: "now",
            }),
          ),
          http.get(`/api/projects/${other}/workspace`, () =>
            HttpResponse.json(
              statusWire({
                workspace: { status: "cold" },
                development_process: { status: "not_running" },
              }),
            ),
          ),
        );
        window.history.pushState({}, "", `/projects/${other}`);
        window.dispatchEvent(new PopStateEvent("popstate"));
        await screen.findByRole("heading", { name: "Other Project" });
        await screen.findByText(/Your workspace is asleep/);
      } else {
        server.use(
          http.get("/api/identity", () =>
            HttpResponse.json({
              authenticated: true,
              accountScope: "b".repeat(64),
            }),
          ),
          http.get(`/api/projects/${id}/workspace`, () =>
            HttpResponse.json(
              statusWire({
                workspace: { status: "cold" },
                development_process: { status: "not_running" },
              }),
            ),
          ),
        );
        const channel = new BroadcastChannel("vibeeasy-dashboard-auth");
        try {
          channel.postMessage("changed");
          await screen.findByText(/Your workspace is asleep/);
        } finally {
          channel.close();
        }
      }
      await waitFor(() => expect(signal?.aborted).toBe(true));
      release();
      expect(screen.queryByText("Workspace active")).toBeNull();
      expect(requests).toBe(0);
    } finally {
      release();
      view.unmount();
    }
  },
);

import {
  focusManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { newId } from "@vibeeasy/contracts";
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, expect, it } from "vitest";
import { App } from "@/app/app";
import { AccountScopeProvider } from "@/lib/query/scope";
import { ProjectDatabaseSettings } from "./components/database-settings";

const project = {
  id: newId("project"),
  object: "project",
  name: "Database fixture",
  slug: "database-fixture",
  database_enabled: false,
  created_at: "2026-10-01T00:00:00Z",
  updated_at: "2026-10-01T00:00:00Z",
  last_activity_at: "2026-10-01T00:00:00Z",
};
let enabled = false;
const server = setupServer(
  http.get("/api/account", () =>
    HttpResponse.json({ email: "human@example.com" }),
  ),
  http.get("/api/identity", () =>
    HttpResponse.json({ authenticated: true, accountScope: "a".repeat(64) }),
  ),
  http.get(`/api/projects/${project.id}/production`, () =>
    HttpResponse.json({ current: null, desired: null, latest: null }),
  ),
  http.get(`/api/projects/${project.id}`, () =>
    HttpResponse.json({ ...project, database_enabled: enabled }),
  ),
);
beforeAll(() => {
  window.scrollTo = () => {};
  server.listen({ onUnhandledRequest: "error" });
});
afterEach(() => {
  cleanup();
  enabled = false;
  server.resetHandlers();
  window.history.replaceState({}, "", "/");
});
afterAll(() => server.close());
function open() {
  window.history.replaceState({}, "", `/projects/${project.id}/settings`);
  render(<App />);
}

it("enables once, blocks pending duplicates and replaces the action with authoritative On state", async () => {
  let calls = 0;
  let release: () => void = () => {};
  server.use(
    http.post(
      `/api/projects/${project.id}/database/enable`,
      async ({ request }) => {
        calls++;
        expect(await request.json()).toEqual({});
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        enabled = true;
        return HttpResponse.json({ ...project, database_enabled: true });
      },
    ),
  );
  open();
  const user = userEvent.setup();
  const button = await screen.findByRole("button", { name: "Enable database" });
  expect(screen.getByText("Off")).toBeTruthy();
  expect(
    screen.getByRole("link", { name: "Settings" }).getAttribute("aria-current"),
  ).toBe("page");
  expect(screen.getByText(/Enabling is permanent/)).toBeTruthy();
  button.focus();
  await user.keyboard("{Enter}");
  await waitFor(() => expect(calls).toBe(1));
  expect(
    screen
      .getByRole("button", { name: "Enabling database…" })
      .hasAttribute("disabled"),
  ).toBe(true);
  expect(screen.getByText("Enabling…")).toBeTruthy();
  await user.click(button);
  expect(calls).toBe(1);
  release();
  await screen.findByText("On");
  await screen.findByText("Database enabled.");
  expect(document.activeElement?.textContent).toBe("Database enabled.");
  expect(screen.queryByRole("button", { name: "Enable database" })).toBeNull();
  expect(screen.queryByRole("button", { name: /disable/i })).toBeNull();
});

it("inspects a lost response without repeating the enable request", async () => {
  let calls = 0;
  let reads = 0;
  server.use(
    http.get(`/api/projects/${project.id}`, () => {
      reads++;
      return HttpResponse.json({ ...project, database_enabled: enabled });
    }),
    http.post(`/api/projects/${project.id}/database/enable`, () => {
      calls++;
      enabled = true;
      return HttpResponse.error();
    }),
  );
  open();
  await userEvent.click(
    await screen.findByRole("button", { name: "Enable database" }),
  );
  await screen.findByText("On");
  expect(calls).toBe(1);
  expect(reads).toBe(2);
});

it("requires inspection after failed recovery and permits retry only after an authoritative Off read", async () => {
  let calls = 0;
  let inspectionFails = true;
  let reads = 0;
  server.use(
    http.get(`/api/projects/${project.id}`, () => {
      reads++;
      return calls > 0 && inspectionFails
        ? HttpResponse.json({}, { status: 400 })
        : HttpResponse.json(project);
    }),
    http.post(`/api/projects/${project.id}/database/enable`, () => {
      calls++;
      return HttpResponse.error();
    }),
  );
  open();
  await userEvent.click(
    await screen.findByRole("button", { name: "Enable database" }),
  );
  await screen.findByText(/Could not confirm database status/);
  expect(screen.getByText("Unconfirmed")).toBeTruthy();
  expect(screen.queryByText("Off", { exact: true })).toBeNull();
  expect(screen.queryByRole("button", { name: "Enable database" })).toBeNull();
  inspectionFails = false;
  await userEvent.click(
    screen.getByRole("button", { name: "Check database status" }),
  );
  await screen.findByText(/Database is still off/);
  expect(screen.getByRole("button", { name: "Enable database" })).toBeTruthy();
  expect(calls).toBe(1);
  expect(reads).toBe(3);
});

it("recovers a failed inspection to On with a read only", async () => {
  let writes = 0;
  let fail = false;
  server.use(
    http.get(`/api/projects/${project.id}`, () =>
      fail
        ? HttpResponse.json({}, { status: 400 })
        : HttpResponse.json({ ...project, database_enabled: enabled }),
    ),
    http.post(`/api/projects/${project.id}/database/enable`, () => {
      writes++;
      enabled = true;
      fail = true;
      return HttpResponse.error();
    }),
  );
  open();
  await userEvent.click(
    await screen.findByRole("button", { name: "Enable database" }),
  );
  await screen.findByText("Unconfirmed");
  fail = false;
  await userEvent.click(
    screen.getByRole("button", { name: "Check database status" }),
  );
  await screen.findByText("On", { exact: true });
  expect(writes).toBe(1);
  expect(screen.queryByRole("button", { name: "Enable database" })).toBeNull();
});

it.each([false, true])(
  "labels retained %s capability after a failed refresh and requires a fresh read",
  async (initial) => {
    enabled = initial;
    let failed = false;
    let writes = 0;
    server.use(
      http.get(`/api/projects/${project.id}`, () =>
        failed
          ? HttpResponse.json({}, { status: 400 })
          : HttpResponse.json({ ...project, database_enabled: enabled }),
      ),
      http.post(`/api/projects/${project.id}/database/enable`, () => {
        writes++;
        return HttpResponse.json({ ...project, database_enabled: true });
      }),
    );
    open();
    await screen.findByText(initial ? "On" : "Off", { exact: true });
    failed = true;
    const refresh = screen.getByRole("button", { name: "Refresh Project" });
    await userEvent.click(refresh);
    await screen.findByText(`Last observed: ${initial ? "On" : "Off"}`);
    expect(
      screen.queryByText(initial ? "On" : "Off", { exact: true }),
    ).toBeNull();
    expect(
      screen.getByText(/Showing the last observed capability/),
    ).toBeTruthy();
    expect(document.activeElement).toBe(refresh);
    if (!initial) {
      const enable = screen.getByRole("button", { name: "Enable database" });
      expect(enable.hasAttribute("disabled")).toBe(true);
      await userEvent.click(enable);
    }
    expect(writes).toBe(0);
    failed = false;
    await userEvent.click(
      screen.getByRole("button", { name: "Try again", exact: true }),
    );
    await screen.findByText(initial ? "On" : "Off", { exact: true });
    if (!initial)
      expect(
        screen
          .getByRole("button", { name: "Enable database" })
          .hasAttribute("disabled"),
      ).toBe(false);
  },
);

it("gates initial Project loading and failed reads before mounting the setting", async () => {
  let settle = () => {};
  let requested = false;
  let fail = true;
  const pending = new Promise<void>((resolve) => {
    settle = resolve;
  });
  server.use(
    http.get(`/api/projects/${project.id}`, async () => {
      requested = true;
      await pending;
      return fail
        ? HttpResponse.json({}, { status: 400 })
        : HttpResponse.json(project);
    }),
  );
  open();
  try {
    await waitFor(() => expect(requested).toBe(true));
    expect(screen.getByText("Loading Project…")).toBeTruthy();
    expect(screen.queryByText("Off", { exact: true })).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Enable database" }),
    ).toBeNull();
    settle();
    await screen.findByRole("alert");
    expect(
      screen.queryByRole("heading", { name: "Database", exact: true }),
    ).toBeNull();
    fail = false;
    await userEvent.click(
      screen.getByRole("button", { name: "Try again", exact: true }),
    );
    await screen.findByText("Off", { exact: true });
  } finally {
    settle();
  }
});

it("never labels missing component data Off outside the parent gate", async () => {
  let settle = () => {};
  const pending = new Promise<void>((resolve) => {
    settle = resolve;
  });
  server.use(
    http.get(`/api/projects/${project.id}`, async () => {
      await pending;
      return HttpResponse.json({}, { status: 400 });
    }),
  );
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <AccountScopeProvider
        value={{ accountScope: "a".repeat(64), isCurrent: () => true }}
      >
        <ProjectDatabaseSettings projectId={project.id} />
      </AccountScopeProvider>
    </QueryClientProvider>,
  );
  try {
    expect(screen.getByText("Loading…", { exact: true })).toBeTruthy();
    expect(screen.queryByText("Off", { exact: true })).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Enable database" }),
    ).toBeNull();
    settle();
    await screen.findByText("Unavailable", { exact: true });
    expect(screen.queryByText("Off", { exact: true })).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Enable database" }),
    ).toBeNull();
  } finally {
    settle();
    cleanup();
    client.clear();
  }
});

it("fences a late enable acknowledgement after account replacement", async () => {
  let settle = () => {};
  let received = false;
  let newReads = 0;
  let acknowledge = () => {};
  const acknowledged = new Promise<void>((resolve) => {
    acknowledge = resolve;
  });
  const pending = new Promise<void>((resolve) => {
    settle = resolve;
  });
  server.use(
    http.post(`/api/projects/${project.id}/database/enable`, async () => {
      received = true;
      await pending;
      acknowledge();
      return HttpResponse.json({ ...project, database_enabled: true });
    }),
  );
  open();
  try {
    await userEvent.click(
      await screen.findByRole("button", { name: "Enable database" }),
    );
    await waitFor(() => expect(received).toBe(true));
    server.use(
      http.get("/api/identity", () =>
        HttpResponse.json({
          authenticated: true,
          accountScope: "b".repeat(64),
        }),
      ),
      http.get(`/api/projects/${project.id}`, () => {
        newReads++;
        return HttpResponse.json(project);
      }),
    );
    focusManager.setFocused(false);
    focusManager.setFocused(true);
    await waitFor(() => expect(newReads).toBeGreaterThan(0));
    await screen.findByText("Off", { exact: true });
    settle();
    await acknowledged;
    await waitFor(() =>
      expect(
        screen
          .getByRole("button", { name: "Enable database" })
          .hasAttribute("disabled"),
      ).toBe(false),
    );
    expect(screen.queryByText("Database enabled.")).toBeNull();
    expect(screen.queryByText("On", { exact: true })).toBeNull();
  } finally {
    settle();
    focusManager.setFocused(undefined);
  }
});

it.each([400, 403])("shows safe inline failure for HTTP %s", async (status) => {
  server.use(
    http.post(`/api/projects/${project.id}/database/enable`, () =>
      HttpResponse.json({ private: "provider secret" }, { status }),
    ),
  );
  open();
  await userEvent.click(
    await screen.findByRole("button", { name: "Enable database" }),
  );
  await screen.findByRole("alert");
  expect(screen.queryByText(/provider secret/)).toBeNull();
  expect(
    screen
      .getByRole("button", { name: "Enable database" })
      .hasAttribute("disabled"),
  ).toBe(false);
});

it("offers no action for an enabled Project", async () => {
  enabled = true;
  open();
  await screen.findByText("On");
  expect(screen.queryByRole("button", { name: "Enable database" })).toBeNull();
  expect(screen.getByText(/released version actually uses it/)).toBeTruthy();
});

it("does not enable an archived Project", async () => {
  server.use(
    http.get(`/api/projects/${project.id}`, () =>
      HttpResponse.json({ ...project, archived_at: project.created_at }),
    ),
  );
  open();
  const button = await screen.findByRole("button", { name: "Enable database" });
  expect(button.hasAttribute("disabled")).toBe(true);
  expect(
    screen.getByText("Archived Projects cannot enable a database."),
  ).toBeTruthy();
});

it("keeps an archived enabled capability read-only without implying Live storage", async () => {
  server.use(
    http.get(`/api/projects/${project.id}`, () =>
      HttpResponse.json({
        ...project,
        database_enabled: true,
        archived_at: project.created_at,
      }),
    ),
  );
  open();
  await screen.findByText("On", { exact: true });
  expect(screen.getByText(/archived Projects are read-only/)).toBeTruthy();
  expect(
    screen.getByText(/Capability alone does not confirm Live storage exists/),
  ).toBeTruthy();
  expect(screen.queryByRole("button", { name: /database/i })).toBeNull();
});

it.each([403, 404])(
  "gates an unavailable Project HTTP %s without mounting Database",
  async (status) => {
    server.use(
      http.get(`/api/projects/${project.id}`, () =>
        HttpResponse.json({}, { status }),
      ),
    );
    open();
    await screen.findByRole("alert");
    expect(screen.getByText(/This Project is unavailable/)).toBeTruthy();
    expect(
      screen.queryByRole("heading", { name: "Database", exact: true }),
    ).toBeNull();
    expect(screen.queryByText("Off", { exact: true })).toBeNull();
    expect(screen.queryByRole("button", { name: /database/i })).toBeNull();
  },
);

it("inspects an invalid cross-Project acknowledgement instead of trusting it", async () => {
  let reads = 0;
  server.use(
    http.get(`/api/projects/${project.id}`, () => {
      reads++;
      return HttpResponse.json({ ...project, database_enabled: enabled });
    }),
    http.post(`/api/projects/${project.id}/database/enable`, () => {
      enabled = true;
      return HttpResponse.json({
        ...project,
        id: newId("project"),
        database_enabled: true,
      });
    }),
  );
  open();
  await userEvent.click(
    await screen.findByRole("button", { name: "Enable database" }),
  );
  await screen.findByText("On");
  expect(reads).toBe(2);
});

it("discards a late mutation result after leaving Settings", async () => {
  let release: () => void = () => {};
  let received = false;
  server.use(
    http.get(`/api/projects/${project.id}/deployments`, () =>
      HttpResponse.json({
        deployments: [],
        has_more: false,
        next_cursor: null,
      }),
    ),
    http.post(`/api/projects/${project.id}/database/enable`, async () => {
      received = true;
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return HttpResponse.json({ ...project, database_enabled: true });
    }),
  );
  open();
  await userEvent.click(
    await screen.findByRole("button", { name: "Enable database" }),
  );
  await waitFor(() => expect(received).toBe(true));
  await userEvent.click(
    screen.getByRole("link", { name: "Deployments", exact: true }),
  );
  await screen.findByText("No deployments yet");
  release();
  await userEvent.click(
    screen.getByRole("link", { name: "Settings", exact: true }),
  );
  await screen.findByText("Off");
  expect(screen.queryByText("Database enabled.")).toBeNull();
});

it("hides retained Project data and actions when recovery discovers lost access", async () => {
  let lostAccess = false;
  let writes = 0;
  server.use(
    http.get(`/api/projects/${project.id}`, () =>
      lostAccess
        ? HttpResponse.json({}, { status: 403 })
        : HttpResponse.json(project),
    ),
    http.post(`/api/projects/${project.id}/database/enable`, () => {
      writes++;
      lostAccess = true;
      return HttpResponse.error();
    }),
  );
  open();
  await userEvent.click(
    await screen.findByRole("button", { name: "Enable database" }),
  );
  await screen.findByRole("alert");
  expect(screen.queryByRole("heading", { name: project.name })).toBeNull();
  expect(
    screen.queryByRole("button", {
      name: /enable database|check database status/i,
    }),
  ).toBeNull();
  expect(writes).toBe(1);
});

it("renders Database without App account controls, reads or credential storage", async () => {
  const accountRequests: string[] = [];
  server.use(
    http.all(`/api/projects/${project.id}/accounts/*`, ({ request }) => {
      accountRequests.push(request.url);
      return HttpResponse.json({}, { status: 404 });
    }),
  );
  server.use(
    http.get(`/api/projects/${project.id}/deployments`, () =>
      HttpResponse.json({
        deployments: [],
        has_more: false,
        next_cursor: null,
      }),
    ),
  );
  open();
  await screen.findByRole("button", { name: "Enable database" });
  window.dispatchEvent(new Event("focus"));
  window.dispatchEvent(new Event("online"));
  await userEvent.click(
    screen.getByRole("link", { name: "Deployments", exact: true }),
  );
  await userEvent.click(
    screen.getByRole("link", { name: "Settings", exact: true }),
  );
  await screen.findByRole("heading", { name: "Database", exact: true });
  expect(screen.queryByRole("heading", { name: /Accounts/i })).toBeNull();
  expect(
    screen.queryByRole("button", {
      name: /first.*user|reset.*password|credentials/i,
    }),
  ).toBeNull();
  expect(screen.queryByLabelText(/password|email|name/i)).toBeNull();
  expect(accountRequests).toEqual([]);
  expect(window.localStorage.length).toBe(0);
  expect(window.sessionStorage.length).toBe(0);
});

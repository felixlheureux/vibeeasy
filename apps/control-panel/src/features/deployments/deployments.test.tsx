import { focusManager } from "@tanstack/react-query";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  type DeploymentResource,
  deploymentStepKeys,
  newId,
  type ProductionResource,
} from "@vibeeasy/contracts";
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, expect, it } from "vitest";
import { App } from "@/app/app";

const projectId = newId("project");
function release(
  status: DeploymentResource["status"],
  flags: Partial<DeploymentResource> = {},
): DeploymentResource {
  return {
    id: newId("deployment"),
    object: "deployment",
    project_id: projectId,
    status,
    current: false,
    desired: false,
    created_at: "2026-10-06T12:00:00Z",
    started_at: null,
    finished_at: null,
    cancel_requested_at: null,
    error: null,
    steps: deploymentStepKeys.map((key) => ({
      key,
      status: "pending",
      started_at: null,
      finished_at: null,
      error: null,
    })),
    ...flags,
  };
}
function production(
  fields: Partial<ProductionResource> = {},
): ProductionResource {
  return {
    object: "production",
    project_id: projectId,
    production_url: null,
    current: null,
    desired: null,
    latest: null,
    ...fields,
  };
}
const server = setupServer(
  http.get("/api/identity", () =>
    HttpResponse.json({ authenticated: true, accountScope: "a".repeat(64) }),
  ),
  http.get("/api/projects/:id", ({ params }) =>
    HttpResponse.json({
      database_enabled: true,
      id: params.id,
      object: "project",
      name: `Project ${params.id}`,
      slug: "fixture",
      created_at: "now",
      updated_at: "now",
      last_activity_at: "now",
    }),
  ),
  http.get("/api/projects/:id/workspace", () =>
    HttpResponse.json({
      workspace: { status: "cold" },
      development_process: { status: "not_running" },
      semantic_process: { status: "not_running" },
      compute: { status: "cold" },
      source: { status: "cold" },
      command: { status: "idle" },
      observed_at: 123,
    }),
  ),
  http.get(`/api/projects/${projectId}/production`, () =>
    HttpResponse.json(production()),
  ),
  http.get(`/api/projects/${projectId}/deployments`, () =>
    HttpResponse.json({ deployments: [], next_cursor: null, has_more: false }),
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
  window.history.replaceState({}, "", "/");
});
afterAll(() => server.close());
function mount(suffix = "") {
  window.history.replaceState({}, "", `/projects/${projectId}${suffix}`);
  render(<App />);
}

it("shows a neutral Overview and useful empty history with URL-owned navigation", async () => {
  mount();
  await screen.findByRole("navigation", { name: "Project views" });
  await userEvent.click(screen.getByRole("link", { name: "Live · Public" }));
  await screen.findByText("Not published yet");
  expect(screen.queryByRole("button", { name: "Copy live link" })).toBeNull();
  await userEvent.click(
    screen.getByRole("link", { name: "Working · Private" }),
  );
  expect(screen.queryByRole("link", { name: "Open production" })).toBeNull();
  await screen.findByText(
    "Your workspace is asleep. Continue with your agent when you are ready to work.",
  );
  expect(screen.queryByTitle("Working app")).toBeNull();
  await userEvent.click(
    screen.getByRole("link", { name: "Deployments", exact: true }),
  );
  await screen.findByText("No deployments yet");
  expect(window.location.pathname).toBe(`/projects/${projectId}/deployments`);
  expect(
    screen
      .getByRole("link", { name: "Deployments", exact: true })
      .getAttribute("aria-current"),
  ).toBe("page");
  expect(
    screen.queryByRole("button", { name: /Deploy$|Cancel|Retry release/ }),
  ).toBeNull();
  await userEvent.click(
    screen.getByRole("link", { name: "Overview", exact: true }),
  );
  await screen.findByRole("region", { name: "Working", exact: true });
});

it.each(["running", "failed", "superseded", "reconciling"] as const)(
  "keeps current A distinct from desired B (%s) and latest C",
  async (status) => {
    const current = release("succeeded", { current: true });
    const desired = release(status, { desired: true });
    const latest = release("queued");
    server.use(
      http.get(`/api/projects/${projectId}/production`, () =>
        HttpResponse.json(
          production({
            current,
            desired,
            latest,
            production_url: "https://application.example.invalid/",
          }),
        ),
      ),
    );
    mount("/deployments");
    const currentRegion = await screen.findByLabelText("Current production");
    expect(within(currentRegion).getByText("Live")).toBeTruthy();
    expect(
      within(currentRegion).getByRole("link", { name: current.id }),
    ).toBeTruthy();
    expect(
      within(currentRegion)
        .getByRole("link", { name: "Open production" })
        .getAttribute("rel"),
    ).toBe("noopener noreferrer");
    const desiredRegion = screen.getByLabelText("Next attempt");
    expect(
      within(desiredRegion).getByRole("link", { name: desired.id }),
    ).toBeTruthy();
    expect(within(desiredRegion).queryByText("Live")).toBeNull();
    expect(
      within(screen.getByLabelText("Latest attempt")).getByRole("link", {
        name: latest.id,
      }),
    ).toBeTruthy();
  },
);

it("retains first-seen server order and loaded rows through a cursor failure with one continuation retry", async () => {
  const first = release("failed"),
    second = release("superseded");
  const cursors: (string | null)[] = [];
  let fail = true;
  server.use(
    http.get(`/api/projects/${projectId}/deployments`, ({ request }) => {
      const cursor = new URL(request.url).searchParams.get("cursor");
      cursors.push(cursor);
      if (!cursor)
        return HttpResponse.json({
          deployments: [first],
          next_cursor: "opaque-cursor",
          has_more: true,
        });
      if (fail) return HttpResponse.json({}, { status: 404 });
      return HttpResponse.json({
        deployments: [first, second],
        next_cursor: null,
        has_more: false,
      });
    }),
  );
  mount("/deployments");
  await screen.findByText("1 deployment loaded");
  await userEvent.click(
    screen.getByRole("button", { name: "Load more deployments" }),
  );
  await screen.findByRole("alert");
  expect(screen.getByRole("link", { name: first.id })).toBeTruthy();
  expect(
    screen.queryByRole("button", { name: "Load more deployments" }),
  ).toBeNull();
  fail = false;
  await userEvent.click(
    screen.getByRole("button", { name: "Try loading more deployments again" }),
  );
  await screen.findByText("2 deployments loaded");
  expect(cursors).toEqual([null, "opaque-cursor", "opaque-cursor"]);
  const rows = within(screen.getByRole("table")).getAllByRole("row");
  expect(rows[1]?.textContent).toContain(first.id);
  expect(rows[2]?.textContent).toContain(second.id);
});

it("deep-links to independently fetched detail and renders all six steps in canonical order", async () => {
  const detail = release("failed");
  detail.steps.reverse();
  detail.steps[0] = {
    key: "activate",
    started_at: null,
    finished_at: null,
    status: "failed",
    error: { code: "deployment.failed", retry: "never" },
  };
  server.use(
    http.get(`/api/projects/${projectId}/deployments/${detail.id}`, () =>
      HttpResponse.json(detail),
    ),
  );
  mount(`/deployments/${detail.id}`);
  const list = await screen.findByRole("list", { name: "Deployment steps" });
  expect(
    within(list)
      .getAllByRole("heading")
      .map((heading) => heading.textContent),
  ).toEqual([
    "Build application",
    "Prepare database",
    "Apply migrations",
    "Publish application",
    "Check application health",
    "Activate production",
  ]);
  expect(
    screen.getByRole("heading", { name: `Project ${projectId}` }),
  ).toBeTruthy();
  await userEvent.click(
    screen.getByRole("link", { name: "Back to deployment history" }),
  );
  await screen.findByText("No deployments yet");
  window.history.back();
  await screen.findByRole("list", { name: "Deployment steps" });
  window.history.forward();
  await screen.findByText("No deployments yet");
});

it.each([
  "wrong-project",
  "wrong-deployment",
  "duplicate-steps",
  "missing-steps",
  "internal-fields",
])("rejects %s detail without exposing data", async (invalid) => {
  const detail = release("failed");
  const response = {
    ...detail,
    ...(invalid === "wrong-project" ? { project_id: newId("project") } : {}),
    ...(invalid === "wrong-deployment" ? { id: newId("deployment") } : {}),
    ...(invalid === "internal-fields" ? { worker_name: "private-secret" } : {}),
    ...(invalid === "duplicate-steps"
      ? { steps: detail.steps.map(() => detail.steps[0]) }
      : {}),
    ...(invalid === "missing-steps" ? { steps: detail.steps.slice(1) } : {}),
  };
  server.use(
    http.get(`/api/projects/${projectId}/deployments/${detail.id}`, () =>
      HttpResponse.json(response),
    ),
  );
  mount(`/deployments/${detail.id}`);
  await screen.findByRole("alert");
  expect(screen.queryByRole("list", { name: "Deployment steps" })).toBeNull();
  expect(document.body.textContent).not.toContain("private-secret");
});

it.each([
  ["queued", "This release is waiting to start."],
  ["running", "This release is in progress."],
  ["succeeded", "This release completed successfully."],
  ["failed", "This release failed."],
  ["superseded", "A newer release replaced this attempt"],
  ["reconciling", "The outcome is still being confirmed."],
  ["cancel_requested", "Cancellation was requested."],
  ["cancelled", "This release was cancelled."],
] as const)(
  "explains the %s release without inferring Live",
  async (status, explanation) => {
    const detail = release(status, { desired: true });
    server.use(
      http.get(`/api/projects/${projectId}/deployments/${detail.id}`, () =>
        HttpResponse.json(detail),
      ),
    );
    mount(`/deployments/${detail.id}`);
    const region = await screen.findByRole("region", {
      name: "Deployment detail",
    });
    await within(region).findByText((text) => text.startsWith(explanation));
    expect(within(region).getByText("Desired release")).toBeTruthy();
    expect(within(region).queryByText("Live", { exact: true })).toBeNull();
    expect(within(region).getByText(detail.id)).toBeTruthy();
    expect(within(region).getAllByRole("listitem")).toHaveLength(6);
    expect(within(region).queryByText("Started", { exact: true })).toBeNull();
    expect(within(region).queryByText("Finished", { exact: true })).toBeNull();
    expect(region.textContent).not.toMatch(/\d+%|ETA/);
  },
);

it("preserves distinct step states, known timestamps and safe reconciling guidance", async () => {
  const statuses = [
    "succeeded",
    "skipped",
    "running",
    "reconciling",
    "failed",
    "pending",
  ] as const;
  const detail = release("reconciling", {
    started_at: "2026-10-06T12:01:00Z",
    cancel_requested_at: "2026-10-06T12:03:00Z",
  });
  detail.steps = detail.steps.map((step, index) => ({
    ...step,
    status: statuses[index] ?? "pending",
    started_at: index === 0 ? "2026-10-06T12:01:00Z" : null,
    finished_at: index === 0 ? "2026-10-06T12:02:00Z" : null,
    error:
      index === 3
        ? { code: "deployment.failed", retry: "inspect_first" }
        : null,
  }));
  server.use(
    http.get(`/api/projects/${projectId}/deployments/${detail.id}`, () =>
      HttpResponse.json(detail),
    ),
  );
  mount(`/deployments/${detail.id}`);
  const list = await screen.findByRole("list", { name: "Deployment steps" });
  const rows = within(list).getAllByRole("listitem");
  [
    "Succeeded",
    "Skipped",
    "Running",
    "Confirming outcome",
    "Failed",
    "Pending",
  ].forEach((label, index) => {
    expect(within(rows[index] as HTMLElement).getByText(label)).toBeTruthy();
  });
  expect(
    rows[0]?.querySelector('time[datetime="2026-10-06T12:02:00Z"]'),
  ).toBeTruthy();
  expect(rows[1]?.querySelector("time")).toBeNull();
  expect(rows[3]?.textContent).toContain("This step needs attention.");
  expect(rows[3]?.textContent).not.toContain("This step failed.");
  expect(
    screen.getByText("Cancellation requested", { exact: true }),
  ).toBeTruthy();
  expect(document.body.textContent).not.toContain("inspect_first");
});

it("retains detail and keyboard focus through refresh failure and observes a later result", async () => {
  let detail = release("running", { desired: true });
  let failedRead = false;
  server.use(
    http.get(`/api/projects/${projectId}/deployments/${detail.id}`, () =>
      failedRead
        ? HttpResponse.json({}, { status: 404 })
        : HttpResponse.json(detail),
    ),
  );
  mount(`/deployments/${detail.id}`);
  await screen.findByRole("list", { name: "Deployment steps" });
  const refresh = screen.getByRole("button", { name: "Refresh release" });
  failedRead = true;
  await userEvent.click(refresh);
  await screen.findByText(
    /Release inspection failed. Showing the last observed/,
  );
  expect(screen.getByText(detail.id)).toBeTruthy();
  expect(screen.getByRole("list", { name: "Deployment steps" })).toBeTruthy();
  expect(document.activeElement).toBe(refresh);
  failedRead = false;
  detail = {
    ...detail,
    status: "succeeded",
    current: true,
    desired: false,
    finished_at: "2026-10-06T12:04:00Z",
    steps: detail.steps.map((step) => ({ ...step, status: "succeeded" })),
  };
  await userEvent.click(refresh);
  await screen.findByText("Live", { exact: true });
  expect(screen.queryByText("Desired release")).toBeNull();
  expect(screen.queryByText(/Release inspection failed/)).toBeNull();
  expect(document.activeElement).toBe(refresh);
  expect(screen.getByText("Finished", { exact: true })).toBeTruthy();
});

it.each([403, 404])(
  "keeps pending detail distinct from denied/missing (%s)",
  async (status) => {
    const detail = release("failed");
    let settle = () => {};
    const pending = new Promise<void>((resolve) => {
      settle = resolve;
    });
    server.use(
      http.get(
        `/api/projects/${projectId}/deployments/${detail.id}`,
        async () => {
          await pending;
          return HttpResponse.json({}, { status });
        },
      ),
    );
    mount(`/deployments/${detail.id}`);
    try {
      await screen.findByText("Loading deployment…");
      expect(
        screen.queryByRole("list", { name: "Deployment steps" }),
      ).toBeNull();
      settle();
      await screen.findByRole("alert");
      expect(
        screen.queryByRole("list", { name: "Deployment steps" }),
      ).toBeNull();
      expect(
        screen.getByRole("link", { name: "Back to deployment history" }),
      ).toBeTruthy();
      expect(screen.queryByText(detail.id)).toBeNull();
    } finally {
      settle();
    }
  },
);

it("keeps a failed Live read distinct from unpublished and preserves Working navigation", async () => {
  server.use(
    http.get(`/api/projects/${projectId}/production`, () =>
      HttpResponse.json({}, { status: 404 }),
    ),
  );
  mount("?app=live");
  await screen.findByRole("alert");
  expect(screen.queryByText("Not published yet")).toBeNull();
  await userEvent.click(
    screen.getByRole("link", { name: "Working · Private" }),
  );
  await screen.findByText("Asleep", { exact: true });
});

it("discards delayed deployment data on account replacement", async () => {
  const old = release("failed");
  let releaseOld = () => {};
  let calls = 0;
  const pending = new Promise<void>((resolve) => {
    releaseOld = resolve;
  });
  server.use(
    http.get(`/api/projects/${projectId}/deployments`, async () => {
      calls++;
      if (calls === 1) {
        await pending;
        return HttpResponse.json({
          deployments: [old],
          next_cursor: null,
          has_more: false,
        });
      }
      return HttpResponse.json({
        deployments: [],
        next_cursor: null,
        has_more: false,
      });
    }),
  );
  mount("/deployments");
  try {
    await waitFor(() => expect(calls).toBe(1));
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
    await screen.findByText("No deployments yet");
    releaseOld();
    expect(screen.queryByRole("link", { name: old.id })).toBeNull();
  } finally {
    releaseOld();
  }
});

it("cannot paint delayed Project A history after navigating to Project B", async () => {
  const otherId = newId("project");
  const old = release("failed");
  let settle = () => {};
  let requested = false;
  const pending = new Promise<void>((resolve) => {
    settle = resolve;
  });
  server.use(
    http.get(`/api/projects/${projectId}/deployments`, async () => {
      requested = true;
      await pending;
      return HttpResponse.json({
        deployments: [old],
        next_cursor: null,
        has_more: false,
      });
    }),
    http.get("/api/projects", () =>
      HttpResponse.json({
        object: "list",
        data: [
          {
            database_enabled: true,
            id: otherId,
            object: "project",
            name: "Project B",
            slug: "project-b",
            created_at: "2026-10-06T12:00:00Z",
            updated_at: "2026-10-06T12:00:00Z",
            last_activity_at: "2026-10-06T12:00:00Z",
          },
        ],
        has_more: false,
        next_cursor: null,
        url: "/v1/projects",
      }),
    ),
    http.get(`/api/projects/${otherId}/production`, () =>
      HttpResponse.json(production({ project_id: otherId })),
    ),
    http.get(`/api/projects/${otherId}/deployments`, () =>
      HttpResponse.json({
        deployments: [],
        next_cursor: null,
        has_more: false,
      }),
    ),
  );
  mount("/deployments");
  try {
    await waitFor(() => expect(requested).toBe(true));
    await userEvent.click(
      within(screen.getByRole("navigation", { name: "Breadcrumb" })).getByRole(
        "link",
        { name: "Projects", exact: true },
      ),
    );
    await userEvent.click(
      await screen.findByRole("link", { name: "Project B" }),
    );
    await userEvent.click(
      await screen.findByRole("link", { name: "Deployments", exact: true }),
    );
    await screen.findByText("No deployments yet");
    settle();
    expect(window.location.pathname).toBe(`/projects/${otherId}/deployments`);
    expect(screen.queryByRole("link", { name: old.id })).toBeNull();
  } finally {
    settle();
  }
});

it.each(["javascript:alert(1)", "https://credential@example.invalid/"])(
  "rejects unsafe production navigation: %s",
  async (production_url) => {
    const current = release("succeeded", { current: true });
    server.use(
      http.get(`/api/projects/${projectId}/production`, () =>
        HttpResponse.json(production({ current, production_url })),
      ),
    );
    mount("?app=live");
    await screen.findByRole("alert");
    expect(screen.queryByRole("link", { name: "Open live app" })).toBeNull();
  },
);

it.each(["running", "failed", "reconciling"] as const)(
  "keeps the exact confirmed Live URL while the next release is %s",
  async (status) => {
    const current = release("succeeded", { current: true });
    const desired = release(status, { desired: true });
    const latest = release("succeeded");
    const liveUrl = "https://application.example.invalid/";
    server.use(
      http.get(`/api/projects/${projectId}/production`, () =>
        HttpResponse.json(
          production({ current, desired, latest, production_url: liveUrl }),
        ),
      ),
    );
    mount("?app=live");
    const live = await screen.findByRole("region", {
      name: "Live",
      exact: true,
    });
    await within(live).findByText(liveUrl);
    expect(
      within(live)
        .getByRole("link", { name: "Open live app" })
        .getAttribute("href"),
    ).toBe(liveUrl);
    expect(
      within(live)
        .getByRole("link", { name: "Open live app" })
        .getAttribute("rel"),
    ).toBe("noopener noreferrer");
    expect(within(live).getByText("Public", { exact: true })).toBeTruthy();
    expect(
      within(live).getByText(
        status === "failed" ? "Update failed" : "Updating",
        { exact: true },
      ),
    ).toBeTruthy();
    expect(
      within(live)
        .getByRole("link", { name: "View details in Deployments" })
        .getAttribute("href"),
    ).toBe(`/projects/${projectId}/deployments/${desired.id}`);
    expect(live.textContent).not.toContain(current.id);
    expect(live.textContent).not.toContain(latest.id);
    expect(live.textContent).not.toMatch(
      /Preview|Development|Production|Checkpoint|HMR/,
    );
    if (status === "failed")
      expect(within(live).getByText(/Your live app is unchanged/)).toBeTruthy();
    const user = userEvent.setup();
    await user.click(
      within(live).getByRole("button", { name: "Copy live link" }),
    );
    await within(live).findByText("Live link copied. Ready to share.");
    expect(await navigator.clipboard.readText()).toBe(liveUrl);
    expect(window.location.search).toBe("?app=live");
  },
);

it("never infers Live from a successful latest release or an unconfirmed URL", async () => {
  server.use(
    http.get(`/api/projects/${projectId}/production`, () =>
      HttpResponse.json(
        production({
          latest: release("succeeded"),
          production_url: "https://unconfirmed.example.invalid/",
        }),
      ),
    ),
  );
  mount("?app=live");
  await screen.findByText("Not published yet");
  expect(screen.queryByRole("link", { name: "Open live app" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Copy live link" })).toBeNull();
  expect(document.body.textContent).not.toContain(
    "unconfirmed.example.invalid",
  );
});

it("reports clipboard denial inline and resets feedback when the live URL changes", async () => {
  const current = release("succeeded", { current: true });
  let liveUrl = "https://first.example.invalid/";
  server.use(
    http.get(`/api/projects/${projectId}/production`, () =>
      HttpResponse.json(production({ current, production_url: liveUrl })),
    ),
  );
  const user = userEvent.setup();
  const clipboard = navigator.clipboard.writeText;
  navigator.clipboard.writeText = async () => {
    throw new Error("denied");
  };
  try {
    mount("?app=live");
    await screen.findByText(liveUrl);
    await user.click(screen.getByRole("button", { name: "Copy live link" }));
    await screen.findByText(/Could not copy. Select the live link/);
    liveUrl = "https://second.example.invalid/";
    await user.click(screen.getByRole("button", { name: "Refresh live app" }));
    await screen.findByText(liveUrl);
    expect(screen.queryByText(/Could not copy/)).toBeNull();
  } finally {
    navigator.clipboard.writeText = clipboard;
  }
});

it.each(["same-current", "same-attempt", "latest-only"])(
  "deduplicates the production summary: %s",
  async (shape) => {
    const current = release("succeeded", { current: true });
    const next = release("succeeded");
    server.use(
      http.get(`/api/projects/${projectId}/production`, () =>
        HttpResponse.json(
          production({
            current: shape === "latest-only" ? null : current,
            desired:
              shape === "same-current"
                ? current
                : shape === "same-attempt"
                  ? next
                  : null,
            latest: shape === "same-current" ? current : next,
            production_url: "https://confirmed.example.invalid/",
          }),
        ),
      ),
    );
    mount("/deployments");
    const summary = await screen.findByRole("region", {
      name: "Current production",
    });
    const productionRegion = screen.getByRole("region", {
      name: "Production",
      exact: true,
    });
    expect(
      within(productionRegion).getAllByRole("link", {
        name: shape === "same-current" ? current.id : next.id,
      }),
    ).toHaveLength(1);
    if (shape === "same-current") {
      expect(screen.queryByRole("region", { name: "Next attempt" })).toBeNull();
      expect(
        screen.queryByRole("region", { name: "Latest attempt" }),
      ).toBeNull();
    } else if (shape === "same-attempt") {
      expect(screen.getByRole("region", { name: "Next attempt" })).toBeTruthy();
      expect(
        screen.queryByRole("region", { name: "Latest attempt" }),
      ).toBeNull();
    } else {
      expect(within(summary).getByText("Not published yet")).toBeTruthy();
      expect(
        within(productionRegion).queryByRole("link", {
          name: "Open production",
        }),
      ).toBeNull();
      expect(
        within(productionRegion).queryByText("Live", { exact: true }),
      ).toBeNull();
      expect(productionRegion.textContent).not.toContain(
        "confirmed.example.invalid",
      );
      expect(
        within(
          screen.getByRole("region", { name: "Latest attempt" }),
        ).getByText("Succeeded"),
      ).toBeTruthy();
    }
  },
);

it.each(["production", "history"])(
  "retains independently read data with explicit stale feedback after %s refresh failure",
  async (owner) => {
    const current = release("succeeded", { current: true });
    let failed = false;
    server.use(
      http.get(`/api/projects/${projectId}/production`, () =>
        failed && owner === "production"
          ? HttpResponse.json({}, { status: 404 })
          : HttpResponse.json(
              production({
                current,
                production_url: "https://confirmed.example.invalid/",
              }),
            ),
      ),
      http.get(`/api/projects/${projectId}/deployments`, () =>
        failed && owner === "history"
          ? HttpResponse.json({}, { status: 404 })
          : HttpResponse.json({
              deployments: [current],
              next_cursor: null,
              has_more: false,
            }),
      ),
    );
    mount("/deployments");
    await screen.findByText("1 deployment loaded");
    const summary = screen.getByRole("region", {
      name: "Production",
      exact: true,
    });
    await within(summary).findByRole("link", { name: current.id });
    failed = true;
    const refresh = screen.getByRole("button", {
      name: owner === "production" ? "Refresh production" : "Refresh history",
    });
    await userEvent.click(refresh);
    await screen.findByRole("alert");
    expect(
      within(summary).getByRole("link", { name: current.id }),
    ).toBeTruthy();
    expect(
      within(screen.getByRole("table")).getByRole("link", { name: current.id }),
    ).toBeTruthy();
    expect(screen.getByText("1 deployment loaded")).toBeTruthy();
    expect(screen.queryByText("Not published yet")).toBeNull();
    expect(screen.queryByText("No deployments yet")).toBeNull();
    await screen.findByText(
      owner === "production"
        ? "Showing the last observed production state. Refresh to confirm what is live now."
        : "Showing previously loaded releases. Refresh to confirm their latest status.",
    );
    failed = false;
    await userEvent.click(
      screen.getByRole("button", { name: "Try again", exact: true }),
    );
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  },
);

it("keeps production pending and unavailable distinct from an independently empty history", async () => {
  let settle = () => {};
  const pending = new Promise<void>((resolve) => {
    settle = resolve;
  });
  server.use(
    http.get(`/api/projects/${projectId}/production`, async () => {
      await pending;
      return HttpResponse.json({}, { status: 404 });
    }),
  );
  mount("/deployments");
  try {
    await screen.findByText("No deployments yet");
    expect(screen.getByText("Loading production…")).toBeTruthy();
    expect(screen.queryByText("Not published yet")).toBeNull();
    settle();
    await screen.findByRole("alert");
    expect(screen.queryByText("Loading production…")).toBeNull();
    expect(screen.queryByText("Not published yet")).toBeNull();
    expect(screen.getByText("No deployments yet")).toBeTruthy();
  } finally {
    settle();
  }
});

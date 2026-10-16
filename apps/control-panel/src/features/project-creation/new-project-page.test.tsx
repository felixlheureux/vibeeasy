import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { newId } from "@vibeeasy/contracts";
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { StrictMode } from "react";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { App } from "@/app/app";
import { buildProjectPrompt } from "@/features/getting-started/project-prompt";
import { queryKeys } from "@/lib/query/keys";
import { routeTree } from "@/routeTree.gen";
import { creationCatalogFixture } from "./catalog-fixture";

const project = {
  id: newId("project"),
  object: "project",
  name: "My Project",
  slug: "my-project",
  database_enabled: true,
  development_state: "not_started",
  created_at: "2026-10-09T00:00:00Z",
  updated_at: "2026-10-09T00:00:00Z",
  last_activity_at: "2026-10-09T00:00:00Z",
};
let savedDescription: string | null = null;
const persistedProject = () => ({ ...project, description: savedDescription });
const server = setupServer(
  http.get("/api/identity", () =>
    HttpResponse.json({ authenticated: true, accountScope: "a".repeat(64) }),
  ),
  http.get(`/api/projects/${project.id}`, () =>
    HttpResponse.json(persistedProject()),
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
  http.get("/api/account", () =>
    HttpResponse.json({ email: "human@example.com" }),
  ),
  http.get("/api/project-creation", () =>
    HttpResponse.json(creationCatalogFixture),
  ),
);
beforeAll(() => {
  window.scrollTo = () => {};
  server.listen({ onUnhandledRequest: "error" });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  server.resetHandlers();
  savedDescription = null;
  window.history.replaceState({}, "", "/");
});
afterAll(() => server.close());
function open() {
  window.history.replaceState({}, "", "/projects/new?method=manual");
  render(<App />);
}
async function choose(starter = "App", name = "My Project", idea = "") {
  await userEvent.click(
    await screen.findByRole("radio", { name: starter, exact: true }),
  );
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  if (name) await userEvent.type(screen.getByLabelText("Project name"), name);
  if (idea)
    await userEvent.type(
      screen.getByLabelText(/What do you want to build/),
      idea,
    );
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
}

it("loads only server starters, supports disclosure and preserves a clear selected radio", async () => {
  server.use(
    http.get("/api/project-creation", () =>
      HttpResponse.json({
        templates: creationCatalogFixture.templates.filter(
          (entry) => entry.key === "website",
        ),
      }),
    ),
  );
  open();
  await screen.findByText("Loading starters…");
  const radio = await screen.findByRole("radio", { name: "Website" });
  expect(screen.getAllByRole("radio")).toHaveLength(1);
  radio.focus();
  await userEvent.keyboard(" ");
  expect((radio as HTMLInputElement).checked).toBe(true);
  await userEvent.click(screen.getByText("Technical details"));
  expect(screen.getByText("Technical starter description.")).toBeTruthy();
});

it("never offers a published starter restricted by current server policy", async () => {
  server.use(
    http.get("/api/project-creation", () =>
      HttpResponse.json({
        templates: creationCatalogFixture.templates.map((entry) => ({
          ...entry,
          inclusion: entry.key === "website" ? "included" : "unknown",
          availability: {
            available: entry.key === "website",
            reason: entry.key === "website" ? null : "policy_unknown",
          },
        })),
      }),
    ),
  );
  open();
  await screen.findByRole("radio", { name: "Website" });
  expect(screen.getAllByRole("radio")).toHaveLength(1);
});

it("offers catalog error recovery and never treats failure as an empty catalog", async () => {
  let unavailable = true;
  server.use(
    http.get("/api/project-creation", () =>
      unavailable
        ? HttpResponse.json({}, { status: 400 })
        : HttpResponse.json(creationCatalogFixture),
    ),
  );
  open();
  await screen.findByRole("alert");
  expect(screen.queryByText(/No starters/)).toBeNull();
  unavailable = false;
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByRole("radio", { name: "App", exact: true });
});

it("rejects an invalid name without a request, then sends once by Enter with description and without locked capabilities", async () => {
  let calls = 0;
  let release: () => void = () => {};
  server.use(
    http.post("/api/projects", async ({ request }) => {
      calls++;
      expect(await request.json()).toEqual({
        name: "My Project",
        template: "app",
        description: "Private idea for my assistant",
        database_enabled: true,
      });
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return HttpResponse.json(persistedProject(), { status: 201 });
    }),
  );
  open();
  await choose("App", "x", "Private idea for my assistant");
  await screen.findByText("Project name must be at least 2 characters");
  expect(calls).toBe(0);
  expect(document.activeElement?.id).toBe("project-name");
  await userEvent.clear(screen.getByLabelText("Project name"));
  await userEvent.type(screen.getByLabelText("Project name"), " My Project ");
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  expect(screen.queryByRole("checkbox")).toBeNull();
  expect(screen.getByText("Database — included and required")).toBeTruthy();
  expect(screen.getByText(/Public signup starts open/)).toBeTruthy();
  screen.getByRole("button", { name: "Create Project" }).focus();
  await userEvent.keyboard("{Enter}{Enter}");
  await waitFor(() => expect(calls).toBe(1));
  expect(
    (
      screen.getByRole("button", {
        name: "Creating Project…",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  release();
  await screen.findByText("Project created. Continue with your assistant.");
  expect(window.location.pathname).toBe(`/projects/${project.id}`);
  expect(window.location.search).toBe("");
  expect(window.localStorage.length).toBe(0);
  expect(window.sessionStorage.length).toBe(0);
});

it.each(["Basic", "Website", "Game"])(
  "uses optional Database policy for %s and excludes roadmap/accounts fields",
  async (starter) => {
    let body: unknown;
    server.use(
      http.post("/api/projects", async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(persistedProject());
      }),
    );
    open();
    await choose(starter);
    const database = screen.getByRole("checkbox");
    expect((database as HTMLInputElement).checked).toBe(false);
    expect((database as HTMLInputElement).disabled).toBe(false);
    if (starter === "Game")
      expect(screen.getByText("Multiplayer — Coming later")).toBeTruthy();
    expect(screen.getAllByRole("checkbox")).toHaveLength(1);
    await userEvent.click(database);
    await userEvent.click(
      screen.getByRole("button", { name: "Create Project" }),
    );
    await screen.findByText("Project created. Continue with your assistant.");
    expect(body).toEqual({
      name: "My Project",
      template: starter.toLowerCase(),
      description: "",
      database_enabled: true,
    });
  },
);

it("resets Database to each newly selected starter's server default", async () => {
  open();
  await choose("Game");
  await userEvent.click(screen.getByRole("checkbox"));
  await userEvent.click(screen.getByRole("button", { name: "Back" }));
  await userEvent.click(screen.getByRole("button", { name: "Back" }));
  await userEvent.click(screen.getByRole("radio", { name: "Website" }));
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  expect((screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(
    false,
  );
});

it("preserves fields after a safe server error and never displays upstream private text", async () => {
  server.use(
    http.post("/api/projects", () =>
      HttpResponse.json({ private: "provider secret" }, { status: 400 }),
    ),
  );
  open();
  await choose("Basic", "My Project", "Keep this idea");
  await userEvent.click(screen.getByRole("button", { name: "Create Project" }));
  await screen.findByRole("alert");
  expect(screen.queryByText(/provider secret/)).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(
    (screen.getByLabelText("Project name") as HTMLInputElement).value,
  ).toBe("My Project");
  expect(
    (screen.getByLabelText(/What do you want to build/) as HTMLInputElement)
      .value,
  ).toBe("Keep this idea");
});

it("blocks replay after response loss and only permits explicit retry after complete authoritative absence", async () => {
  let writes = 0,
    reads = 0;
  let inspectionFails = true;
  server.use(
    http.post("/api/projects", async ({ request }) => {
      savedDescription =
        ((await request.json()) as { description?: string }).description ??
        null;
      writes++;
      return HttpResponse.error();
    }),
    http.get("/api/projects", ({ request }) => {
      reads++;
      expect(new URL(request.url).searchParams.get("q")).toBe("My Project");
      return inspectionFails
        ? HttpResponse.json({}, { status: 400 })
        : HttpResponse.json({
            object: "list",
            url: "/v1/projects",
            data: [],
            has_more: false,
            next_cursor: null,
          });
    }),
  );
  open();
  await choose();
  await userEvent.click(screen.getByRole("button", { name: "Create Project" }));
  await screen.findByRole("button", { name: "Check Projects" });
  expect(
    (
      screen.getByRole("button", {
        name: "Create Project",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  await userEvent.click(screen.getByRole("button", { name: "Check Projects" }));
  await screen.findByText(/Could not inspect Projects/);
  expect(writes).toBe(1);
  inspectionFails = false;
  await userEvent.click(screen.getByRole("button", { name: "Check Projects" }));
  await screen.findByText(/No Project with this name/);
  expect(writes).toBe(1);
  expect(reads).toBe(2);
  await userEvent.click(screen.getByRole("button", { name: "Create Project" }));
  await waitFor(() => expect(writes).toBe(2));
});

it.each([false, true])(
  "keeps creation unconfirmed when search has a match or more pages (%s)",
  async (more) => {
    let writes = 0;
    server.use(
      http.post("/api/projects", async ({ request }) => {
        savedDescription =
          ((await request.json()) as { description?: string }).description ??
          null;
        writes++;
        return HttpResponse.error();
      }),
      http.get("/api/projects", () =>
        HttpResponse.json({
          object: "list",
          url: "/v1/projects",
          data: more ? [] : [project],
          has_more: more,
          next_cursor: more ? "opaque" : null,
        }),
      ),
    );
    open();
    await choose();
    await userEvent.click(
      screen.getByRole("button", { name: "Create Project" }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "Check Projects" }),
    );
    await screen.findByText(
      more ? /search has more results/ : /A Project with this name exists/,
    );
    expect(
      (
        screen.getByRole("button", {
          name: "Create Project",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(
      screen.queryByRole("heading", { name: "Project created" }),
    ).toBeNull();
    expect(writes).toBe(1);
  },
);

it("submits a source-only Project when optional Database stays off", async () => {
  let body: unknown;
  server.use(
    http.post("/api/projects", async ({ request }) => {
      body = await request.json();
      return HttpResponse.json({ ...project, database_enabled: false });
    }),
  );
  open();
  await choose("Basic");
  await userEvent.click(screen.getByRole("button", { name: "Create Project" }));
  await screen.findByText("Project created. Continue with your assistant.");
  expect(body).toEqual({
    name: "My Project",
    template: "basic",
    description: "",
    database_enabled: false,
  });
});

it("uses the returned required policy rather than inferring Database from the starter key", async () => {
  server.use(
    http.get("/api/project-creation", () =>
      HttpResponse.json({
        templates: creationCatalogFixture.templates.map((entry) => ({
          ...entry,
          database: {
            ...entry.database,
            required: true,
            default_enabled: true,
          },
        })),
      }),
    ),
  );
  open();
  await choose("Basic");
  expect(screen.queryByRole("checkbox")).toBeNull();
  expect(screen.getByText("Database — included and required")).toBeTruthy();
});

it("requires inspection for an acknowledgement with the wrong name or capability", async () => {
  server.use(
    http.post("/api/projects", () =>
      HttpResponse.json({ ...project, name: "Another Project" }),
    ),
  );
  open();
  await choose();
  await userEvent.click(screen.getByRole("button", { name: "Create Project" }));
  await screen.findByRole("button", { name: "Check Projects" });
  expect(screen.queryByRole("heading", { name: "Project created" })).toBeNull();
});

it("discards transient values and a late success after route teardown", async () => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
  let release: () => void = () => {};
  let received = false;
  server.use(
    http.post("/api/projects", async () => {
      received = true;
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return HttpResponse.json(persistedProject());
    }),
  );
  open();
  await choose("App", "My Project", "Transient idea");
  await userEvent.click(screen.getByRole("button", { name: "Create Project" }));
  await waitFor(() => expect(received).toBe(true));
  await userEvent.click(
    screen.getByRole("link", { name: "Guide", exact: true }),
  );
  await screen.findByRole("heading", { name: "Guide", exact: true });
  release();
  expect(screen.queryByRole("heading", { name: "Project created" })).toBeNull();
  cleanup();
  open();
  await userEvent.click(
    await screen.findByRole("radio", { name: "App", exact: true }),
  );
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  expect(
    (screen.getByLabelText("Project name") as HTMLInputElement).value,
  ).toBe("");
  expect(
    (screen.getByLabelText(/What do you want to build/) as HTMLInputElement)
      .value,
  ).toBe("");
});

it("rechecks identity when the catalog discovers an expired human session", async () => {
  let expired = false;
  server.use(
    http.get("/api/identity", () =>
      expired
        ? HttpResponse.json({}, { status: 401 })
        : HttpResponse.json({
            authenticated: true,
            accountScope: "a".repeat(64),
          }),
    ),
    http.get("/api/project-creation", () => {
      expired = true;
      return HttpResponse.json({}, { status: 401 });
    }),
  );
  open();
  await screen.findByRole("button", { name: "Login", exact: true });
  expect(screen.queryByRole("radio")).toBeNull();
});

it("copies the saved description with accessible feedback before and after refresh", async () => {
  const user = userEvent.setup();
  const clipboard = vi
    .spyOn(navigator.clipboard, "writeText")
    .mockRejectedValueOnce(new Error("denied"));
  let writes = 0;
  server.use(
    http.post("/api/projects", async ({ request }) => {
      savedDescription =
        ((await request.json()) as { description?: string }).description ??
        null;
      writes++;
      return HttpResponse.json(persistedProject());
    }),
    http.get(`/api/projects/${project.id}`, () =>
      HttpResponse.json(persistedProject()),
    ),
  );
  open();
  await choose("App", "My Project", "<script>raw idea</script>");
  await user.click(screen.getByRole("button", { name: "Create Project" }));
  await screen.findByText("Project created. Continue with your assistant.");
  const heading = await screen.findByRole("heading", { name: project.name });
  expect(document.activeElement).toBe(heading);
  expect(window.location.pathname).toBe(`/projects/${project.id}`);
  expect(screen.queryByRole("link", { name: "Open Project" })).toBeNull();
  expect(
    screen
      .getAllByRole("link", { name: "Guide", exact: true })
      .some((link) => link.getAttribute("href") === "/guide"),
  ).toBe(true);
  await user.click(screen.getByRole("button", { name: "Copy prompt" }));
  await screen.findByText(/Could not copy/);
  const exact = buildProjectPrompt({
    name: project.name,
    projectId: project.id,
    idea: "<script>raw idea</script>",
  });
  expect(clipboard).toHaveBeenLastCalledWith(exact);
  clipboard.mockResolvedValue();
  await user.click(screen.getByRole("button", { name: "Copy prompt" }));
  await screen.findByText("Copied—paste it into your assistant.");
  expect(
    screen.getByText(/User-provided idea/).querySelector("script"),
  ).toBeNull();
  expect(window.location.search).not.toMatch(/idea|script/);
  cleanup();
  render(<App />);
  await screen.findByRole("heading", { name: project.name });
  await screen.findByRole("button", { name: "Copy prompt" });
  expect(
    screen.queryByText("Project created. Continue with your assistant."),
  ).toBeNull();
  expect(screen.getByText(/raw idea/)).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Copy prompt" }));
  expect(clipboard).toHaveBeenLastCalledWith(exact);
  expect(writes).toBe(1);
  expect(window.localStorage.length).toBe(0);
  expect(window.sessionStorage.length).toBe(0);
});

it("keeps multiline Enter native and preserves values through review Edit actions", async () => {
  let writes = 0;
  server.use(
    http.post("/api/projects", async ({ request }) => {
      savedDescription =
        ((await request.json()) as { description?: string }).description ??
        null;
      writes++;
      return HttpResponse.json(persistedProject());
    }),
  );
  open();
  await userEvent.click(
    await screen.findByRole("radio", { name: "Basic", exact: true }),
  );
  expect(
    screen.getByRole("heading", { name: "Choose a starter" }),
  ).toBeTruthy();
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  await userEvent.type(screen.getByLabelText("Project name"), "My Project");
  const idea = screen.getByLabelText(
    /What do you want to build/,
  ) as HTMLTextAreaElement;
  expect(idea.tagName).toBe("TEXTAREA");
  await userEvent.type(idea, "First line{Enter}Second line");
  expect(idea.value).toBe("First line\nSecond line");
  expect(
    screen.getByRole("heading", { name: "Name your Project" }),
  ).toBeTruthy();
  expect(writes).toBe(0);
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  await userEvent.click(
    screen.getByRole("button", { name: "Edit name and idea" }),
  );
  expect(
    (screen.getByLabelText(/What do you want to build/) as HTMLTextAreaElement)
      .value,
  ).toBe("First line\nSecond line");
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  await userEvent.click(screen.getByRole("button", { name: "Edit starter" }));
  expect(document.activeElement).toBe(
    screen.getByRole("heading", { name: "Choose a starter" }),
  );
  expect(
    (
      screen.getByRole("radio", {
        name: "Basic",
        exact: true,
      }) as HTMLInputElement
    ).checked,
  ).toBe(true);
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  expect(
    (screen.getByLabelText("Project name") as HTMLInputElement).value,
  ).toBe("My Project");
  expect(writes).toBe(0);
});

it.each(["removed", "required"])(
  "preserves dirty input but blocks a %s starter policy after catalog refresh",
  async (change) => {
    let removed = false;
    let reads = 0;
    let writes = 0;
    server.use(
      http.get("/api/project-creation", () => {
        reads++;
        return HttpResponse.json({
          templates: creationCatalogFixture.templates
            .filter(
              (entry) =>
                !removed || change !== "removed" || entry.key !== "basic",
            )
            .map((entry) =>
              removed && change === "required" && entry.key === "basic"
                ? {
                    ...entry,
                    database: {
                      ...entry.database,
                      required: true,
                      default_enabled: true,
                    },
                  }
                : entry,
            ),
        });
      }),
      http.post("/api/projects", async ({ request }) => {
        savedDescription =
          ((await request.json()) as { description?: string }).description ??
          null;
        writes++;
        return HttpResponse.json(persistedProject());
      }),
    );
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const router = createRouter({
      routeTree,
      history: createMemoryHistory({
        initialEntries: ["/projects/new?method=manual"],
      }),
    });
    render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await choose("Basic", "My Project", "Keep my idea");
    removed = true;
    await act(async () => {
      await client.invalidateQueries({
        queryKey: queryKeys.projectCreation("a".repeat(64)),
      });
    });
    await waitFor(() => expect(reads).toBe(2));
    await screen.findByText(
      change === "removed"
        ? /This starter is no longer available/
        : /database policy changed/,
    );
    expect(
      (
        screen.getByRole("button", {
          name: "Create Project",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    await userEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(
      (screen.getByLabelText("Project name") as HTMLInputElement).value,
    ).toBe("My Project");
    expect(
      (
        screen.getByLabelText(
          /What do you want to build/,
        ) as HTMLTextAreaElement
      ).value,
    ).toBe("Keep my idea");
    expect(writes).toBe(0);
    if (change === "required") {
      await userEvent.click(screen.getByRole("button", { name: "Back" }));
      expect(
        (
          screen.getByRole("radio", {
            name: "Basic",
            exact: true,
          }) as HTMLInputElement
        ).checked,
      ).toBe(true);
      await userEvent.click(screen.getByRole("button", { name: "Continue" }));
      await userEvent.click(screen.getByRole("button", { name: "Continue" }));
      expect(
        (
          screen.getByRole("button", {
            name: "Create Project",
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(false);
    }
    cleanup();
    client.clear();
  },
);

it("rejects an over-limit idea before review and sends no creation request", async () => {
  let writes = 0;
  server.use(
    http.post("/api/projects", async ({ request }) => {
      savedDescription =
        ((await request.json()) as { description?: string }).description ??
        null;
      writes++;
      return HttpResponse.json(persistedProject());
    }),
  );
  open();
  await userEvent.click(
    await screen.findByRole("radio", { name: "Basic", exact: true }),
  );
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  await userEvent.type(screen.getByLabelText("Project name"), "My Project");
  // Model an oversized field event as well as native maxlength enforcement.
  fireEvent.change(screen.getByLabelText(/What do you want to build/), {
    target: { value: "x".repeat(2001) },
  });
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByText("Keep your idea to 2,000 characters or fewer.");
  expect(document.activeElement?.id).toBe("project-idea");
  expect(screen.queryByRole("button", { name: "Create Project" })).toBeNull();
  expect(writes).toBe(0);
});

function openScoped(path = "/projects/new?method=manual", strict = false) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  const tree = (
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
  render(strict ? <StrictMode>{tree}</StrictMode> : tree);
  return { client, router };
}

it.each(["rejected", "cancelled"])(
  "keeps a known committed Project after %s navigation, never retrying create",
  async (failure) => {
    let writes = 0;
    server.use(
      http.post("/api/projects", async ({ request }) => {
        savedDescription =
          ((await request.json()) as { description?: string }).description ??
          null;
        writes++;
        return HttpResponse.json(persistedProject());
      }),
    );
    const { router, client } = openScoped();
    await choose("App", "My Project", "Private route failure idea");
    const navigate = vi.spyOn(router, "navigate");
    if (failure === "rejected")
      navigate.mockRejectedValueOnce(new Error("route failed"));
    else navigate.mockResolvedValueOnce();
    await userEvent.click(
      screen.getByRole("button", { name: "Create Project" }),
    );
    await screen.findByText(
      /Your Project was created, but could not be opened/,
    );
    expect(screen.queryByRole("button", { name: "Create Project" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Check Projects" })).toBeNull();
    expect(writes).toBe(1);
    await userEvent.click(
      screen.getByRole("link", { name: "Open My Project" }),
    );
    await screen.findByText(/Private route failure idea/);
    expect(router.state.location.pathname).toBe(`/projects/${project.id}`);
    expect(writes).toBe(1);
    cleanup();
    client.clear();
  },
);

it("preserves the saved description through StrictMode revalidation, tabs and returning from Guide", async () => {
  let writes = 0;
  server.use(
    http.post("/api/projects", async ({ request }) => {
      savedDescription =
        ((await request.json()) as { description?: string }).description ??
        null;
      writes++;
      return HttpResponse.json(persistedProject());
    }),
    http.get(`/api/projects/${project.id}/production`, () =>
      HttpResponse.json({ current: null, desired: null, latest: null }),
    ),
  );
  const { router, client } = openScoped("/projects/new?method=manual", true);
  const idea = "Synthetic strictly private idea";
  await choose("App", "My Project", idea);
  await userEvent.click(screen.getByRole("button", { name: "Create Project" }));
  await screen.findByText(new RegExp(idea));
  await userEvent.click(
    screen.getByRole("button", { name: "Refresh Project" }),
  );
  await userEvent.click(screen.getByRole("link", { name: "Live · Public" }));
  expect(screen.queryByText(new RegExp(idea))).toBeNull();
  await userEvent.click(
    screen.getByRole("link", { name: "Working · Private" }),
  );
  await screen.findByText(new RegExp(idea));
  await act(async () => {
    await router.invalidate();
  });
  expect(screen.getByText(new RegExp(idea))).toBeTruthy();
  expect(
    JSON.stringify(
      client
        .getQueryCache()
        .getAll()
        .map((query) => query.state.data),
    ),
  ).toContain(idea);
  expect(
    JSON.stringify(
      client
        .getMutationCache()
        .getAll()
        .map((mutation) => mutation.state.variables),
    ),
  ).toContain(idea);
  expect(JSON.stringify(router.state.location)).not.toContain(idea);
  await act(async () => {
    await router.navigate({ to: "/guide" });
  });
  await screen.findByRole("heading", { name: "Guide", exact: true });
  await act(async () => {
    await router.navigate({
      to: "/projects/$projectId",
      params: { projectId: project.id },
      search: {},
    });
  });
  await screen.findByRole("button", { name: "Copy prompt" });
  expect(screen.getByText(new RegExp(idea))).toBeTruthy();
  expect(
    screen.queryByText("Project created. Continue with your assistant."),
  ).toBeNull();
  expect(writes).toBe(1);
  cleanup();
  client.clear();
});

it("discards a delayed old-account success before cache or destination publication", async () => {
  let release = () => {};
  let received = false;
  let accountScope = "a".repeat(64);
  server.use(
    http.get("/api/identity", () =>
      HttpResponse.json({ authenticated: true, accountScope }),
    ),
    http.post("/api/projects", async () => {
      received = true;
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return HttpResponse.json(persistedProject());
    }),
  );
  const { router, client } = openScoped();
  await choose("App", "My Project", "Old account idea");
  await userEvent.click(screen.getByRole("button", { name: "Create Project" }));
  await waitFor(() => expect(received).toBe(true));
  accountScope = "b".repeat(64);
  await act(async () => {
    await client.invalidateQueries({ queryKey: queryKeys.identity() });
  });
  await screen.findByRole("radio", { name: "App", exact: true });
  await act(async () => {
    release();
  });
  expect(router.state.location.pathname).toBe("/projects/new");
  expect(
    client.getQueryData(queryKeys.project("a".repeat(64), project.id)),
  ).toBeUndefined();
  expect(
    client.getQueryData(queryKeys.project(accountScope, project.id)),
  ).toBeUndefined();
  expect(screen.queryByText(/Old account idea/)).toBeNull();
  cleanup();
  client.clear();
});

it.each(["authorized", "forbidden", "malformed"])(
  "resolves %s legacy bookmarks without creation or a success receipt",
  async (state) => {
    let writes = 0,
      reads = 0;
    server.use(
      http.post("/api/projects", async ({ request }) => {
        savedDescription =
          ((await request.json()) as { description?: string }).description ??
          null;
        writes++;
        return HttpResponse.json(persistedProject());
      }),
      http.get(`/api/projects/${project.id}`, () => {
        reads++;
        return state === "forbidden"
          ? HttpResponse.json({}, { status: 403 })
          : HttpResponse.json(project);
      }),
    );
    const { router, client } = openScoped(
      `/projects/new?project_id=${state === "malformed" ? "prj_invalid" : project.id}`,
    );
    if (state === "authorized") {
      await screen.findByRole("heading", { name: project.name });
      expect(router.state.location.pathname).toBe(`/projects/${project.id}`);
      expect(router.state.location.search).toEqual({});
      await screen.findByRole("button", { name: "Copy prompt" });
      expect(
        screen.queryByText("Project created. Continue with your assistant."),
      ).toBeNull();
    } else await screen.findByRole("alert");
    expect(writes).toBe(0);
    expect(reads).toBe(state === "malformed" ? 0 : 1);
    expect(screen.queryByRole("button", { name: "Create Project" })).toBeNull();
    cleanup();
    client.clear();
  },
);

it.each(["Project", "account"])(
  "ends a confirmed handoff on %s replacement even when returning to the original identity",
  async (replacement) => {
    const otherId = newId("project");
    let accountScope = "a".repeat(64);
    server.use(
      http.get("/api/identity", () =>
        HttpResponse.json({ authenticated: true, accountScope }),
      ),
      http.post("/api/projects", async ({ request }) => {
        savedDescription =
          ((await request.json()) as { description?: string }).description ??
          null;
        return HttpResponse.json(persistedProject());
      }),
      http.get(`/api/projects/${project.id}`, () =>
        HttpResponse.json(
          accountScope === "a".repeat(64) ? persistedProject() : project,
        ),
      ),
      http.get(`/api/projects/${otherId}`, () =>
        HttpResponse.json({ ...project, id: otherId, name: "Another Project" }),
      ),
    );
    const { router, client } = openScoped();
    await choose("App", "My Project", "Never carry between identities");
    await userEvent.click(
      screen.getByRole("button", { name: "Create Project" }),
    );
    await screen.findByText(/Never carry between identities/);
    if (replacement === "Project") {
      await act(async () => {
        await router.navigate({
          to: "/projects/$projectId",
          params: { projectId: otherId },
          search: {},
        });
      });
      await screen.findByRole("heading", { name: "Another Project" });
      expect(screen.queryByText(/Never carry between identities/)).toBeNull();
      await act(async () => {
        await router.navigate({
          to: "/projects/$projectId",
          params: { projectId: project.id },
          search: {},
        });
      });
    } else {
      for (const next of ["b".repeat(64), "a".repeat(64)]) {
        accountScope = next;
        await act(async () => {
          await client.invalidateQueries({ queryKey: queryKeys.identity() });
        });
        await screen.findByRole("button", { name: "Copy prompt" });
        if (next === "b".repeat(64))
          expect(
            screen.queryByText(/Never carry between identities/),
          ).toBeNull();
        else
          expect(
            await screen.findByText(/Never carry between identities/),
          ).toBeTruthy();
      }
    }
    await screen.findByRole("button", { name: "Copy prompt" });
    expect(screen.getByText(/Never carry between identities/)).toBeTruthy();
    expect(
      screen.queryByText("Project created. Continue with your assistant."),
    ).toBeNull();
    cleanup();
    client.clear();
  },
);

it("shows method navigation without a catalog or write, and AI setup survives reload without creating", async () => {
  let catalogs = 0;
  let writes = 0;
  server.use(
    http.get("/api/project-creation", () => {
      catalogs++;
      return HttpResponse.json(creationCatalogFixture);
    }),
    http.post("/api/projects", () => {
      writes++;
      return HttpResponse.json(project);
    }),
  );
  const { router } = openScoped("/projects/new");
  await screen.findByRole("heading", {
    name: "How would you like to get started?",
  });
  const ai = screen.getByRole("link", { name: "Let my AI set it up" });
  expect(ai.getAttribute("href")).toContain("method=ai");
  await userEvent.click(ai);
  await screen.findByRole("button", { name: "Copy prompt" });
  await userEvent.click(
    screen.getByRole("button", { name: "Already connected" }),
  );
  expect(screen.queryByRole("radio")).toBeNull();
  expect(catalogs).toBe(0);
  expect(writes).toBe(0);
  expect(router.state.location.search).toEqual({ method: "ai" });
  cleanup();
  openScoped("/projects/new?method=ai");
  await screen.findByRole("button", { name: "Already connected" });
  await userEvent.click(
    screen.getByRole("link", { name: "Back to setup choice" }),
  );
  await screen.findByRole("heading", {
    name: "How would you like to get started?",
  });
  expect(catalogs).toBe(0);
  await userEvent.click(
    screen.getByRole("link", { name: "Choose the setup myself" }),
  );
  await screen.findByRole("radio", { name: "Basic", exact: true });
  expect(catalogs).toBe(1);
  expect(writes).toBe(0);
});

it("warns on manual draft abandonment and keeps step and fields when leaving is cancelled", async () => {
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  const { router } = openScoped();
  await userEvent.click(
    await screen.findByRole("radio", { name: "Basic", exact: true }),
  );
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  await userEvent.type(
    screen.getByLabelText("Project name"),
    "Keep this draft",
  );
  await userEvent.click(
    screen.getByRole("link", { name: "Back to setup choice" }),
  );
  await waitFor(() => expect(confirm).toHaveBeenCalledOnce());
  expect(router.state.location.search).toEqual({ method: "manual" });
  expect(
    (screen.getByLabelText("Project name") as HTMLInputElement).value,
  ).toBe("Keep this draft");
  confirm.mockReturnValue(true);
  await userEvent.click(
    screen.getByRole("link", { name: "Back to setup choice" }),
  );
  await screen.findByRole("heading", {
    name: "How would you like to get started?",
  });
  await userEvent.click(
    screen.getByRole("link", { name: "Choose the setup myself" }),
  );
  await screen.findByRole("heading", { name: "Choose a starter" });
  expect(
    (
      screen.getByRole("radio", {
        name: "Basic",
        exact: true,
      }) as HTMLInputElement
    ).checked,
  ).toBe(false);
});

it("keeps an unknown creation in inspect-first state when navigation tries to change setup", async () => {
  let writes = 0;
  server.use(
    http.post("/api/projects", () => {
      writes++;
      return HttpResponse.error();
    }),
  );
  const { router } = openScoped("/projects/new");
  await userEvent.click(
    await screen.findByRole("link", { name: "Choose the setup myself" }),
  );
  await choose("Basic");
  await userEvent.click(screen.getByRole("button", { name: "Create Project" }));
  await screen.findByText(
    "Creation could not be confirmed. Check Projects before trying again.",
  );
  await userEvent.click(
    screen.getByRole("link", { name: "Back to setup choice" }),
  );
  await screen.findByText(
    "Creation is still unconfirmed. Check Projects here before changing setup.",
  );
  expect(router.state.location.search).toEqual({ method: "manual" });
  expect(
    (
      screen.getByRole("button", {
        name: "Create Project",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  expect(writes).toBe(1);
});

it("rejects unknown method values and gives the authorized legacy Project selector precedence", async () => {
  openScoped("/projects/new?method=unsupported");
  await screen.findByRole("alert");
  expect(screen.queryByRole("button", { name: "Copy prompt" })).toBeNull();
  cleanup();
  const { router } = openScoped(
    `/projects/new?project_id=${project.id}&method=unsupported`,
  );
  await screen.findByRole("heading", { name: project.name, exact: true });
  expect(router.state.location.pathname).toBe(`/projects/${project.id}`);
});

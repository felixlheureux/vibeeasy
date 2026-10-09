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
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { App } from "@/app/app";
import { queryKeys } from "@/lib/query/keys";
import { routeTree } from "@/routeTree.gen";
import { creationCatalogFixture } from "./catalog-fixture";

const project = {
  id: newId("project"),
  object: "project",
  name: "My Project",
  slug: "my-project",
  database_enabled: true,
  created_at: "2026-10-09T00:00:00Z",
  updated_at: "2026-10-09T00:00:00Z",
  last_activity_at: "2026-10-09T00:00:00Z",
};
const server = setupServer(
  http.get("/api/identity", () =>
    HttpResponse.json({ authenticated: true, accountScope: "a".repeat(64) }),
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
  window.history.replaceState({}, "", "/");
});
afterAll(() => server.close());
function open() {
  window.history.replaceState({}, "", "/projects/new");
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

it("rejects an invalid name without a request, then sends once by Enter without idea or locked capabilities", async () => {
  let calls = 0;
  let release: () => void = () => {};
  server.use(
    http.post("/api/projects", async ({ request }) => {
      calls++;
      expect(await request.json()).toEqual({
        name: "My Project",
        template: "app",
        database_enabled: true,
      });
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return HttpResponse.json(project, { status: 201 });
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
  await screen.findByRole("heading", { name: "Project created" });
  expect(window.location.search).toContain(project.id);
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
        return HttpResponse.json(project);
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
    await screen.findByRole("heading", { name: "Project created" });
    expect(body).toEqual({
      name: "My Project",
      template: starter.toLowerCase(),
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
    http.post("/api/projects", () => {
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
      http.post("/api/projects", () => {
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
  await screen.findByRole("heading", { name: "Project created" });
  expect(body).toEqual({
    name: "My Project",
    template: "basic",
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
  let release: () => void = () => {};
  let received = false;
  server.use(
    http.post("/api/projects", async () => {
      received = true;
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return HttpResponse.json(project);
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

it("hands off exact transient idea, accessible copy feedback and navigation; refresh uses durable identity only", async () => {
  const user = userEvent.setup();
  const clipboard = vi
    .spyOn(navigator.clipboard, "writeText")
    .mockRejectedValueOnce(new Error("denied"));
  let writes = 0;
  server.use(
    http.post("/api/projects", () => {
      writes++;
      return HttpResponse.json(project);
    }),
    http.get(`/api/projects/${project.id}`, () => HttpResponse.json(project)),
  );
  open();
  await choose("App", "My Project", "<script>raw idea</script>");
  await user.click(screen.getByRole("button", { name: "Create Project" }));
  const heading = await screen.findByRole("heading", {
    name: "Project created",
  });
  expect(document.activeElement).toBe(heading);
  expect(
    screen.getByRole("link", { name: "Open Project" }).getAttribute("href"),
  ).toBe(`/projects/${project.id}`);
  expect(
    screen
      .getAllByRole("link", { name: "Guide", exact: true })
      .some((link) => link.getAttribute("href") === "/guide"),
  ).toBe(true);
  await user.click(screen.getByRole("button", { name: "Copy prompt" }));
  await screen.findByText(/Could not copy/);
  const exact =
    'Continue working on my VibeEasy Project "My Project".\nThe Project already exists.\n\nI want to build <script>raw idea</script>.\n\nInspect the Project and current starter first.\nAsk only the questions needed for the first useful version,\nthen build it and show me the Working app.';
  expect(clipboard).toHaveBeenLastCalledWith(exact);
  clipboard.mockResolvedValue();
  await user.click(screen.getByRole("button", { name: "Copy prompt" }));
  await screen.findByText("Copied. Paste it in your assistant.");
  expect(
    screen.getByText(/I want to build/).querySelector("script"),
  ).toBeNull();
  expect(window.location.search).not.toMatch(/idea|script/);
  cleanup();
  render(<App />);
  await screen.findByRole("heading", { name: "Project created" });
  expect(screen.queryByText(/raw idea/)).toBeNull();
  await user.click(screen.getByRole("button", { name: "Copy prompt" }));
  expect(clipboard).toHaveBeenLastCalledWith(
    'Continue working on my VibeEasy Project "My Project".\nThe Project already exists.\n\nInspect the Project and current starter first.\nAsk me what I want to build, then ask only the questions\nneeded for the first useful version.\nBuild it and show me the Working app.',
  );
  expect(writes).toBe(1);
  expect(window.localStorage.length).toBe(0);
  expect(window.sessionStorage.length).toBe(0);
});

it("keeps multiline Enter native and preserves values through review Edit actions", async () => {
  let writes = 0;
  server.use(
    http.post("/api/projects", () => {
      writes++;
      return HttpResponse.json(project);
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
      http.post("/api/projects", () => {
        writes++;
        return HttpResponse.json(project);
      }),
    );
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const router = createRouter({
      routeTree,
      history: createMemoryHistory({ initialEntries: ["/projects/new"] }),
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
    http.post("/api/projects", () => {
      writes++;
      return HttpResponse.json(project);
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

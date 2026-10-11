import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { newId } from "@vibeeasy/contracts";
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, expect, it } from "vitest";
import { queryKeys } from "@/lib/query/keys";
import { routeTree } from "@/routeTree.gen";
import { creationCatalogFixture } from "../project-creation/catalog-fixture";
import { projectsQuery } from "./queries";

const scope = "a".repeat(64);
const project = {
  id: newId("project"),
  object: "project",
  name: "Existing",
  slug: "existing",
  database_enabled: false,
  created_at: "2026-10-09T00:00:00Z",
  updated_at: "2026-10-09T00:00:00Z",
  last_activity_at: "2026-10-09T00:00:00Z",
};
const page = (data: unknown[] = [], has_more = false) => ({
  object: "list",
  url: "/v1/projects",
  data,
  has_more,
  next_cursor: has_more ? "next" : null,
});
const server = setupServer(
  http.get("/api/identity", () =>
    HttpResponse.json({ authenticated: true, accountScope: scope }),
  ),
  http.get("/api/projects", () => HttpResponse.json(page())),
  http.get("/api/project-creation", () =>
    HttpResponse.json(creationCatalogFixture),
  ),
  http.get("/api/account", () =>
    HttpResponse.json({ email: "reader@example.invalid" }),
  ),
);
const clients: QueryClient[] = [];
beforeAll(() => {
  window.scrollTo = () => {};
  server.listen({ onUnhandledRequest: "error" });
});
afterEach(() => {
  cleanup();
  for (const client of clients.splice(0)) client.clear();
  server.resetHandlers();
});
afterAll(() => server.close());
function open(entry = "/") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 60_000 } },
  });
  clients.push(client);
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/guide", entry] }),
  });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { client, router };
}

it("replaces only the default landing, reuses one read, and Back / Not now exit without a loop", async () => {
  let reads = 0;
  server.use(
    http.get("/api/projects", ({ request }) => {
      reads++;
      expect(new URL(request.url).searchParams.get("include_archived")).toBe(
        "true",
      );
      return HttpResponse.json(page());
    }),
  );
  const { router } = open();
  await screen.findByRole("heading", {
    name: "How would you like to get started?",
  });
  expect(router.state.location.pathname).toBe("/projects/new");
  expect(screen.queryByRole("radio")).toBeNull();
  expect(
    screen.getByRole("link", { name: "Let my AI set it up" }),
  ).toBeTruthy();
  expect(screen.queryByLabelText("Search Projects")).toBeNull();
  expect(reads).toBe(1);
  await userEvent.click(screen.getByRole("link", { name: "Read the Guide" }));
  await screen.findByRole("heading", { name: "Guide", exact: true });
  await act(async () => router.history.back());
  await screen.findByRole("heading", {
    name: "How would you like to get started?",
  });
  await act(async () => router.history.back());
  await screen.findByRole("heading", { name: "Guide", exact: true });
  expect(reads).toBe(1);
});

it.each([
  "/?q=missing",
  "/?archived=false",
  "/guide",
  "/account",
  "/account/security",
])("preserves explicit destination %s", async (entry) => {
  const { router } = open(entry);
  await waitFor(() =>
    expect(screen.queryByText("Checking your session")).toBeNull(),
  );
  await screen.findByRole("main");
  await waitFor(() => expect(router.state.status).toBe("idle"));
  expect(router.state.location.pathname).toBe(entry.split("?")[0]);
  expect(
    screen.queryByRole("heading", {
      name: "How would you like to get started?",
    }),
  ).toBeNull();
});

it.each([
  page([project]),
  page([{ ...project, archived_at: project.created_at }]),
  page([], true),
])(
  "does not infer emptiness from existing or incomplete pages %j",
  async (response) => {
    server.use(http.get("/api/projects", () => HttpResponse.json(response)));
    const { router } = open();
    await screen.findByLabelText("Search Projects");
    await waitFor(() =>
      expect(screen.queryByText("Loading Projects…")).toBeNull(),
    );
    expect(router.state.location.pathname).toBe("/");
  },
);

it.each([400, 403])("preserves failed or denied reads (%s)", async (status) => {
  server.use(
    http.get("/api/projects", () => HttpResponse.json({}, { status })),
  );
  const { router } = open();
  await screen.findByRole("alert");
  expect(router.state.location.pathname).toBe("/");
  expect(
    screen.queryByRole("heading", {
      name: "How would you like to get started?",
    }),
  ).toBeNull();
});

it("preloading root performs no decision and stale cached emptiness waits for a fresh nonempty read", async () => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  let reads = 0;
  server.use(
    http.get("/api/projects", async () => {
      reads++;
      await pending;
      return HttpResponse.json(page([project]));
    }),
  );
  const { client, router } = open("/guide");
  await screen.findByRole("heading", { name: "Guide", exact: true });
  client.setQueryData(projectsQuery(scope, "", true).queryKey, {
    pages: [page()],
    pageParams: [undefined],
  });
  await act(async () => {
    await router.preloadRoute({ to: "/" });
  });
  expect(router.state.location.pathname).toBe("/guide");
  expect(reads).toBe(0);
  try {
    await act(async () => {
      await router.navigate({ to: "/" });
    });
    await screen.findByText("Loading Projects…");
    expect(router.state.location.pathname).toBe("/");
    expect(screen.queryByLabelText("Search Projects")).toBeNull();
    release();
    await screen.findByRole("link", { name: "Existing" });
    expect(router.state.location.pathname).toBe("/");
    expect(reads).toBe(1);
  } finally {
    release();
  }
});

it("a delayed empty read cannot redirect after leaving root", async () => {
  let release!: () => void;
  let started = false;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  server.use(
    http.get("/api/projects", async () => {
      started = true;
      await pending;
      return HttpResponse.json(page());
    }),
  );
  const { router } = open();
  try {
    await waitFor(() => expect(started).toBe(true));
    await userEvent.click(
      screen.getByRole("link", { name: "Guide", exact: true }),
    );
    await screen.findByRole("heading", { name: "Guide", exact: true });
    release();
    await act(async () => {
      await pending;
    });
    expect(router.state.location.pathname).toBe("/guide");
  } finally {
    release();
  }
});

it("discards A's delayed empty result when B signs in with an existing Project", async () => {
  let release!: () => void;
  let started = false;
  let account = scope;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  server.use(
    http.get("/api/identity", () =>
      HttpResponse.json({ authenticated: true, accountScope: account }),
    ),
    http.get("/api/projects", async () => {
      if (account !== scope) return HttpResponse.json(page([project]));
      started = true;
      await pending;
      return HttpResponse.json(page());
    }),
  );
  const { client, router } = open();
  try {
    await waitFor(() => expect(started).toBe(true));
    account = "b".repeat(64);
    await act(async () => {
      await client.invalidateQueries({ queryKey: queryKeys.identity() });
    });
    await screen.findByRole("link", { name: "Existing" });
    release();
    await act(async () => {
      await pending;
    });
    expect(router.state.location.pathname).toBe("/");
    expect(
      screen.queryByRole("heading", {
        name: "How would you like to get started?",
      }),
    ).toBeNull();
  } finally {
    release();
  }
});

it("heading updates and list invalidations never reset or eject an active creation Form", async () => {
  const { client, router } = open("/projects/new?method=manual");
  await userEvent.click(
    await screen.findByRole("radio", { name: "Basic", exact: true }),
  );
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  await userEvent.type(screen.getByLabelText("Project name"), "Keep my input");
  const options = projectsQuery(scope, "", true);
  act(() => {
    client.setQueryData(options.queryKey, {
      pages: [page()],
      pageParams: [undefined],
    });
  });
  await screen.findByRole("heading", { name: "Create your first Project" });
  expect(
    (screen.getByLabelText("Project name") as HTMLInputElement).value,
  ).toBe("Keep my input");
  await act(async () => {
    await client.invalidateQueries({ queryKey: options.queryKey });
  });
  expect(router.state.location.pathname).toBe("/projects/new");
  expect(
    (screen.getByLabelText("Project name") as HTMLInputElement).value,
  ).toBe("Keep my input");
});

it("finishes landing after delayed same-account identity verification, without another Project read", async () => {
  let releaseRead!: () => void;
  let releaseIdentity!: () => void;
  let started = false;
  let identityStarted = false;
  let verifying = false;
  let reads = 0;
  const pendingRead = new Promise<void>((resolve) => {
    releaseRead = resolve;
  });
  const pendingIdentity = new Promise<void>((resolve) => {
    releaseIdentity = resolve;
  });
  server.use(
    http.get("/api/identity", async () => {
      if (verifying) {
        identityStarted = true;
        await pendingIdentity;
      }
      return HttpResponse.json({ authenticated: true, accountScope: scope });
    }),
    http.get("/api/projects", async () => {
      reads++;
      started = true;
      await pendingRead;
      return HttpResponse.json(page());
    }),
  );
  const { client, router } = open("/guide");
  try {
    await screen.findByRole("heading", { name: "Guide", exact: true });
    await act(async () => {
      await router.navigate({ to: "/" });
    });
    await waitFor(() => expect(started).toBe(true));
    verifying = true;
    let verification!: Promise<void>;
    act(() => {
      verification = client.invalidateQueries({
        queryKey: queryKeys.identity(),
      });
    });
    await waitFor(() => expect(identityStarted).toBe(true));
    releaseRead();
    await waitFor(() =>
      expect(
        client.getQueryState(projectsQuery(scope, "", true).queryKey)
          ?.fetchStatus,
      ).toBe("idle"),
    );
    expect(router.state.location.pathname).toBe("/");
    releaseIdentity();
    await act(async () => {
      await verification;
    });
    await screen.findByRole("heading", {
      name: "How would you like to get started?",
    });
    expect(reads).toBe(1);
  } finally {
    releaseRead();
    releaseIdentity();
  }
});

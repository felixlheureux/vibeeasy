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
import { StrictMode } from "react";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { DashboardShell } from "@/components/shell/dashboard-shell";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import * as reporting from "@/lib/errors/report";
import { App } from "./app";

const renderFault = vi.hoisted(() => ({ active: false, root: false }));
vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@tanstack/react-router")>();
  const { createElement } = await import("react");
  return {
    ...actual,
    Outlet: (props: React.ComponentProps<typeof actual.Outlet>) => {
      if (renderFault.root) throw new Error("private-root-stack");
      return createElement(actual.Outlet, props);
    },
    RouterProvider: (
      props: React.ComponentProps<typeof actual.RouterProvider>,
    ) => {
      if (renderFault.active)
        throw new Error("private-stack https://signed.invalid/secret");
      return createElement(actual.RouterProvider, props);
    },
  };
});

const shellProjectId = newId("project");
const server = setupServer(
  http.get("/api/projects", () =>
    HttpResponse.json({
      object: "list",
      // Shell tests use a returning account; empty landing has its own route matrix.
      data: [
        {
          id: shellProjectId,
          object: "project",
          name: "Shell fixture",
          slug: "shell-fixture",
          database_enabled: false,
          created_at: "2026-10-09T00:00:00Z",
          updated_at: "2026-10-09T00:00:00Z",
          last_activity_at: "2026-10-09T00:00:00Z",
        },
      ],
      has_more: false,
      url: "/v1/projects",
    }),
  ),
);
beforeAll(() => {
  window.scrollTo = () => {};
  server.listen({ onUnhandledRequest: "error" });
});
afterEach(() => {
  cleanup();
  localStorage.removeItem("vibeeasy-appearance");
  document.documentElement.classList.remove("dark", "light");
  vi.restoreAllMocks();
  renderFault.active = false;
  renderFault.root = false;
  focusManager.setFocused(undefined);
  server.resetHandlers();
  window.history.replaceState({}, "", "/");
});
afterAll(() => server.close());

describe("control panel shell", () => {
  it("renders SPA credentials in place and retains the selected deep link", async () => {
    server.use(
      http.get("/api/identity", () => new HttpResponse(null, { status: 401 })),
    );
    window.history.replaceState({}, "", "/getting-started?assistant=gemini");
    render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
    await screen.findByRole("heading", { name: "Welcome back" });
    expect(screen.getByLabelText("Email")).toBeTruthy();
    expect(screen.getByLabelText("Password")).toBeTruthy();
    const providers = screen.getAllByRole("button", {
      name: /^Login with (Apple|Google)$/,
    });
    expect(providers.map((button) => button.textContent)).toEqual([
      "Login with Apple",
      "Login with Google",
    ]);
    for (const button of providers) {
      expect(button.getAttribute("type")).toBe("button");
      expect(button.querySelector("svg")?.getAttribute("aria-hidden")).toBe(
        "true",
      );
      await userEvent.click(button);
      expect(screen.getByRole("status").textContent).toBe(
        `${button.getAttribute("value")} login is not available yet.`,
      );
    }
    expect(window.location.pathname).toBe("/guide");
    expect(screen.queryByRole("heading", { name: "Projects" })).toBeNull();
  });

  it("renders SPA signup with canonical password guidance", async () => {
    window.history.replaceState({}, "", "/signup");
    render(<App />);
    await screen.findByRole("heading", { name: "Create your account" });
    expect(screen.getByLabelText("Email")).toBeTruthy();
    expect(screen.getByLabelText("Password").getAttribute("autocomplete")).toBe(
      "new-password",
    );
  });

  it("keeps an outage distinct from unauthenticated state and recovers on request", async () => {
    let requests = 0;
    server.use(
      http.get("/api/identity", () => {
        requests += 1;
        return requests === 1
          ? HttpResponse.json({ error: "unavailable" }, { status: 503 })
          : HttpResponse.json({
              authenticated: true,
              accountScope: "a".repeat(64),
            });
      }),
    );
    render(<App />);
    expect(
      await screen.findByRole("heading", {
        name: "Connection unavailable",
      }),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Continue to sign in" }),
    ).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByRole("heading", { name: "Projects" }),
    ).toBeTruthy();
    expect(requests).toBe(2);
  });

  it("rejects malformed identity response through the schema boundary", async () => {
    server.use(
      http.get("/api/identity", () =>
        HttpResponse.json({ authenticated: "yes" }),
      ),
    );
    render(<App />);
    expect(
      await screen.findByRole("heading", {
        name: "Connection unavailable",
      }),
    ).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Projects" })).toBeNull();
  });

  it("does not treat resource permission failure as sign-out", async () => {
    server.use(
      http.get("/api/identity", () =>
        HttpResponse.json(
          {
            type: "https://vibeeasy.dev/problems/auth.insufficient_scope",
            status: 403,
            code: "auth.insufficient_scope",
            title: "Insufficient permission",
            detail: "Authorize the required access and try again.",
            retry: "after_user_action",
            next_action: "reauthorize",
          },
          {
            status: 403,
            headers: { "content-type": "application/problem+json" },
          },
        ),
      ),
    );
    render(<App />);
    expect(
      await screen.findByRole("heading", {
        name: "Access unavailable",
      }),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Continue to sign in" }),
    ).toBeNull();
  });

  it("keeps the private shell mounted during unresolved background verification", async () => {
    let requests = 0;
    let release: (() => void) | undefined;
    server.use(
      http.get("/api/identity", async () => {
        requests += 1;
        if (requests > 1)
          await new Promise<void>((resolve) => {
            release = resolve;
          });
        return HttpResponse.json({
          authenticated: true,
          accountScope: (requests === 1 ? "a" : "b").repeat(64),
        });
      }),
    );
    render(<App />);
    expect(
      await screen.findByRole("heading", { name: "Projects" }),
    ).toBeTruthy();
    await userEvent.click(
      screen.getByRole("button", { name: "Account", exact: true }),
    );
    await screen.findByRole("menuitem", { name: "Sign out" });
    focusManager.setFocused(false);
    focusManager.setFocused(true);
    await waitFor(() => expect(requests).toBe(2));
    expect(screen.getByRole("heading", { name: "Projects" })).toBeTruthy();
    expect(
      screen.queryByRole("status", { name: "Checking your session" }),
    ).toBeNull();
    release?.();
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    expect(
      await screen.findByRole("heading", { name: "Projects" }),
    ).toBeTruthy();
  });

  it("keeps navigation available after an invalid deep-link search value", async () => {
    server.use(
      http.get("/api/identity", () =>
        HttpResponse.json({
          authenticated: true,
          accountScope: "a".repeat(64),
        }),
      ),
    );
    window.history.replaceState({}, "", "/?archived=invalid");
    render(<App />);
    expect(
      await screen.findByRole("heading", {
        name: "This page could not load",
      }),
    ).toBeTruthy();
    await userEvent.click(screen.getByRole("link", { name: "Control panel" }));
    expect(
      await screen.findByRole("heading", { name: "Projects" }),
    ).toBeTruthy();
  });
});

it("keeps global navigation, route focus and private account utilities scoped to the shell", async () => {
  server.use(
    http.get("/api/identity", () =>
      HttpResponse.json({ authenticated: true, accountScope: "a".repeat(64) }),
    ),
  );
  render(<App />);
  const user = userEvent.setup();
  await screen.findByRole("heading", { name: "Projects" });
  const main = screen.getByRole("main");
  expect(
    screen
      .getByRole("link", { name: "Projects", exact: true })
      .getAttribute("aria-current"),
  ).toBe("page");
  await user.click(screen.getByRole("link", { name: "Guide" }));
  await screen.findByRole("heading", { name: "Guide" });
  expect(
    screen.getByRole("link", { name: "Guide" }).getAttribute("aria-current"),
  ).toBe("page");
  expect(
    screen
      .getByRole("link", { name: "Projects", exact: true })
      .getAttribute("aria-current"),
  ).toBeNull();
  expect(document.activeElement).toBe(document.getElementById("main"));
  await user.click(
    screen.getByRole("button", { name: "Account", exact: true }),
  );
  await screen.findByRole("menuitem", { name: "Sign out" });
  await user.keyboard("{Escape}");
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Account", exact: true }),
    ),
  );
  await user.click(screen.getByRole("link", { name: "View Projects" }));
  await screen.findByRole("heading", { name: "Projects" });
  expect(screen.getByRole("main")).toBe(main);
  expect(screen.queryByRole("menu")).toBeNull();
  focusManager.setFocused(false);
  focusManager.setFocused(true);
  await screen.findByRole("heading", { name: "Projects" });
  expect(screen.queryByRole("menu")).toBeNull();
});

it("recovers a child search error inside the private shell without losing navigation", async () => {
  server.use(
    http.get("/api/identity", () =>
      HttpResponse.json({
        authenticated: true,
        accountScope: "a".repeat(64),
      }),
    ),
  );
  window.history.replaceState({}, "", "/?archived=invalid");
  render(<App />);
  await screen.findByRole("heading", {
    name: "This page could not load",
  });
  expect(
    screen.getByRole("navigation", { name: "Global navigation" }),
  ).toBeTruthy();
  expect(screen.getAllByRole("main")).toHaveLength(1);
  await userEvent.click(screen.getByRole("link", { name: "Guide" }));
  await screen.findByRole("heading", { name: "Guide" });
});

it("preserves validated search and archive filters", async () => {
  server.use(
    http.get("/api/identity", () =>
      HttpResponse.json({
        authenticated: true,
        accountScope: "a".repeat(64),
      }),
    ),
  );
  window.history.replaceState({}, "", "/?q=needle&archived=false");
  render(<App />);
  const input = await screen.findByLabelText("Search Projects");
  expect((input as HTMLInputElement).value).toBe("needle");
  expect(
    screen
      .getByRole("button", { name: "Include archived" })
      .getAttribute("aria-pressed"),
  ).toBe("false");
});

it.each([false, true, "invite"])(
  "validates SPA credentials and prevents duplicate pending submits (signup=%s)",
  async (signup) => {
    let authenticated = false;
    let requests = 0;
    let release: (() => void) | undefined;
    let submitted: unknown;
    server.use(
      http.get("/api/identity", () =>
        authenticated
          ? HttpResponse.json({
              authenticated: true,
              accountScope: "a".repeat(64),
            })
          : new HttpResponse(null, { status: 401 }),
      ),
      http.post(
        signup ? "/api/sign-up" : "/api/sign-in",
        async ({ request }) => {
          requests++;
          submitted = await request.json();
          await new Promise<void>((resolve) => {
            release = resolve;
          });
          authenticated = true;
          return new HttpResponse(null, { status: 204 });
        },
      ),
    );
    if (signup)
      window.history.replaceState(
        {},
        "",
        signup === "invite"
          ? "/signup?invite=vbe_beta_test-invitation"
          : "/signup",
      );
    render(<App />);
    const user = userEvent.setup();
    await screen.findByRole("heading", {
      name: signup ? "Create your account" : "Welcome back",
    });
    const submit = screen.getByRole("button", {
      name: signup ? "Create Account" : "Login",
      exact: true,
    });
    expect(screen.getByLabelText("Email").getAttribute("placeholder")).toBe(
      "m@example.com",
    );
    expect(
      screen.queryByRole("link", { name: "Forgot your password?" }),
    ).toBeNull();
    if (signup)
      expect(screen.getByText(/Closed-beta access is required/)).toBeTruthy();
    await user.click(submit);
    expect(requests).toBe(0);
    expect(screen.getByLabelText("Email").getAttribute("aria-invalid")).toBe(
      "true",
    );
    await user.type(screen.getByLabelText("Email"), "person@example.com");
    await user.type(
      screen.getByLabelText("Password"),
      signup ? "short" : " unchanged password ",
    );
    if (signup) {
      await user.click(submit);
      expect(requests).toBe(0);
      await user.clear(screen.getByLabelText("Password"));
      await user.type(
        screen.getByLabelText("Password"),
        " unchanged password ",
      );
    }
    // Keyboard and button share one semantic submission path.
    if (signup) await user.type(screen.getByLabelText("Password"), "{Enter}");
    else await user.click(submit);
    await waitFor(() => expect(requests).toBe(1));
    expect(
      screen
        .getByRole("button", { name: "Please wait…" })
        .hasAttribute("disabled"),
    ).toBe(true);
    await user.click(screen.getByRole("button", { name: "Please wait…" }));
    await user.keyboard("{Enter}");
    expect(requests).toBe(1);
    expect(submitted).toEqual({
      email: "person@example.com",
      password: " unchanged password ",
      ...(signup === "invite"
        ? { invite_token: "vbe_beta_test-invitation" }
        : {}),
    });
    release?.();
    await screen.findByRole("heading", { name: "Projects" });
    expect(window.location.origin).toBe("http://localhost:3000");
  },
);

it("inspects a committed login after losing its response without replaying credentials", async () => {
  let authenticated = false;
  let requests = 0;
  server.use(
    http.get("/api/identity", () =>
      authenticated
        ? HttpResponse.json({
            authenticated: true,
            accountScope: "a".repeat(64),
          })
        : new HttpResponse(null, { status: 401 }),
    ),
    http.post("/api/sign-in", () => {
      requests++;
      authenticated = true;
      return HttpResponse.error();
    }),
  );
  render(<App />);
  const user = userEvent.setup();
  await screen.findByRole("heading", { name: "Welcome back" });
  await user.type(screen.getByLabelText("Email"), "person@example.com");
  await user.type(screen.getByLabelText("Password"), "test password");
  await user.click(screen.getByRole("button", { name: "Login", exact: true }));
  await screen.findByRole("heading", { name: "Projects" });
  expect(requests).toBe(1);
});

it.each([false, true])(
  "fences private data after SPA sign-out, including a lost response (lost=%s)",
  async (lost) => {
    let authenticated = true;
    let requests = 0;
    server.use(
      http.get("/api/identity", () =>
        authenticated
          ? HttpResponse.json({
              authenticated: true,
              accountScope: "a".repeat(64),
            })
          : new HttpResponse(null, { status: 401 }),
      ),
      http.post("/api/sign-out", () => {
        requests++;
        authenticated = false;
        return lost
          ? HttpResponse.error()
          : new HttpResponse(null, { status: 204 });
      }),
    );
    render(<App />);
    await screen.findByRole("heading", { name: "Projects" });
    await userEvent.click(
      screen.getByRole("button", { name: "Account", exact: true }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Sign out" }),
    );
    await screen.findByRole("heading", { name: "Welcome back" });
    expect(screen.queryByRole("heading", { name: "Projects" })).toBeNull();
    expect(requests).toBe(1);
  },
);

it("rechecks a peer session signal and removes private rendering after confirmed logout", async () => {
  let authenticated = true;
  server.use(
    http.get("/api/identity", () =>
      authenticated
        ? HttpResponse.json({
            authenticated: true,
            accountScope: "a".repeat(64),
          })
        : new HttpResponse(null, { status: 401 }),
    ),
  );
  render(<App />);
  await screen.findByRole("heading", { name: "Projects" });
  const channel = new BroadcastChannel("vibeeasy-dashboard-auth");
  try {
    authenticated = false;
    channel.postMessage("changed");
    await screen.findByRole("heading", { name: "Welcome back" });
    expect(screen.queryByRole("heading", { name: "Projects" })).toBeNull();
  } finally {
    channel.close();
  }
});

it("keeps logout recovery inspection-only across closing and reopening account utilities", async () => {
  let inspections = 0;
  let mutations = 0;
  server.use(
    http.post("/api/sign-out", () => {
      mutations++;
      return HttpResponse.error();
    }),
    http.get("/api/identity", () => {
      inspections++;
      return new HttpResponse(null, { status: 503 });
    }),
  );
  const client = new QueryClient();
  try {
    render(
      <QueryClientProvider client={client}>
        <DashboardShell
          home={<a href="/">Home</a>}
          navigation={<a href="/guide">Guide</a>}
          accountActions={<SignOutButton menu />}
          header="Projects"
          pathname="/"
          navigationEffects={null}
        >
          <input aria-label="Retained content" defaultValue="Unsaved" />
        </DashboardShell>
      </QueryClientProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Account" }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Sign out" }),
    );
    await screen.findByRole("menuitem", { name: "Check session" });
    const trigger = screen.getByRole("button", { name: "Account" });
    const content = screen.getByLabelText("Retained content");
    await userEvent.keyboard("{Escape}");
    window.dispatchEvent(new Event("resize"));
    document.documentElement.classList.add("dark");
    expect(screen.getByRole("button", { name: "Account" })).toBe(trigger);
    expect(screen.getByLabelText("Retained content")).toBe(content);
    await userEvent.click(screen.getByRole("button", { name: "Account" }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Check session" }),
    );
    await screen.findByRole("menuitem", { name: "Check session" });
    expect(inspections).toBe(2);
    expect(mutations).toBe(1);
  } finally {
    client.clear();
  }
});

it("moves persisted Light/Dark/System appearance into account settings", async () => {
  server.use(
    http.get("/api/identity", () =>
      HttpResponse.json({ authenticated: true, accountScope: "a".repeat(64) }),
    ),
  );
  render(<App />);
  await userEvent.click(
    await screen.findByRole("button", { name: "Account", exact: true }),
  );
  expect(
    await screen.findByRole("menuitem", { name: "Security" }),
  ).toBeTruthy();
  await userEvent.click(
    await screen.findByRole("menuitem", { name: "Appearance" }),
  );
  await screen.findByRole("heading", { name: "Appearance", exact: true });
  expect(window.location.pathname).toBe("/account/appearance");
  expect(
    screen
      .getByRole("link", { name: "Account", exact: true })
      .getAttribute("aria-current"),
  ).toBeNull();
  expect(
    (screen.getByRole("radio", { name: "System" }) as HTMLInputElement).checked,
  ).toBe(true);
  const dark = screen.getByRole("radio", { name: "Dark" });
  await userEvent.click(dark);
  expect((dark as HTMLInputElement).checked).toBe(true);
  expect(document.documentElement.classList.contains("dark")).toBe(true);
  expect(localStorage.getItem("vibeeasy-appearance")).toBe("dark");
  expect(document.activeElement).toBe(dark);
  cleanup();
  render(<App />);
  expect(
    ((await screen.findByRole("radio", { name: "Dark" })) as HTMLInputElement)
      .checked,
  ).toBe(true);
  await userEvent.click(screen.getByRole("radio", { name: "Light" }));
  expect(document.documentElement.classList.contains("dark")).toBe(false);
  await userEvent.click(screen.getByRole("radio", { name: "System" }));
  expect(localStorage.getItem("vibeeasy-appearance")).toBe("system");
  expect(
    screen
      .getByRole("radio", { name: "System" })
      .getAttribute("aria-describedby"),
  ).toBe("theme-system-description");
  expect(screen.getByText("Match your device’s appearance.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: /save/i })).toBeNull();
});

it("loads read-only Account from the account menu and safely retries an outage", async () => {
  let reads = 0;
  server.use(
    http.get("/api/identity", () =>
      HttpResponse.json({ authenticated: true, accountScope: "a".repeat(64) }),
    ),
    http.get("/api/account", () =>
      ++reads === 1
        ? new HttpResponse(null, { status: 503 })
        : HttpResponse.json({ email: "person@example.com" }),
    ),
  );
  render(<App />);
  await userEvent.click(
    await screen.findByRole("button", { name: "Account", exact: true }),
  );
  await userEvent.click(
    await screen.findByRole("menuitem", { name: "Account", exact: true }),
  );
  await screen.findByRole("alert");
  expect(window.location.pathname).toBe("/account");
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByText("person@example.com");
  expect(screen.getByText("Email").tagName).toBe("DT");
  expect(screen.getByText("person@example.com").tagName).toBe("DD");
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(reads).toBe(2);
});

it.each([{}, { email: "" }, { email: "invalid" }])(
  "keeps missing or malformed Account data unavailable: %j",
  async (body) => {
    server.use(
      http.get("/api/identity", () =>
        HttpResponse.json({
          authenticated: true,
          accountScope: "a".repeat(64),
        }),
      ),
      http.get("/api/account", () => HttpResponse.json(body)),
    );
    window.history.replaceState({}, "", "/account");
    render(<App />);
    await screen.findByRole("alert");
    expect(screen.queryByRole("definition")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(
      screen.getByRole("navigation", { name: "Account settings" }),
    ).toBeTruthy();
  },
);

it("expires the session when the account read rejects authentication", async () => {
  let authenticated = true;
  server.use(
    http.get("/api/identity", () =>
      authenticated
        ? HttpResponse.json({
            authenticated: true,
            accountScope: "a".repeat(64),
          })
        : new HttpResponse(null, { status: 401 }),
    ),
    http.get("/api/account", () => {
      authenticated = false;
      return new HttpResponse(null, { status: 401 });
    }),
  );
  window.history.replaceState({}, "", "/account");
  render(<App />);
  await screen.findByRole("heading", { name: "Welcome back" });
  expect(screen.queryByRole("heading", { name: "Account" })).toBeNull();
});

it("never paints an old account email after replacement, including delayed reads", async () => {
  let scope = "a";
  let release: (() => void) | undefined;
  server.use(
    http.get("/api/identity", () =>
      HttpResponse.json({
        authenticated: true,
        accountScope: scope.repeat(64),
      }),
    ),
    http.get("/api/account", async () => {
      const current = scope;
      if (current === "a")
        await new Promise<void>((resolve) => {
          release = resolve;
        });
      return HttpResponse.json({ email: `${current}@example.com` });
    }),
  );
  window.history.replaceState({}, "", "/account");
  render(<App />);
  await screen.findByRole("status", { name: "Loading account" });
  await waitFor(() => expect(release).toBeDefined());
  scope = "b";
  const channel = new BroadcastChannel("vibeeasy-dashboard-auth");
  try {
    channel.postMessage("changed");
    await screen.findByText("b@example.com");
    release?.();
    await waitFor(() => expect(screen.queryByText("a@example.com")).toBeNull());
    expect(localStorage.getItem("account")).toBeNull();
  } finally {
    channel.close();
    release?.();
  }
});

it("retains the safe child failure when reporting throws and retry does not replay writes", async () => {
  const report = vi
    .spyOn(reporting, "reportUnexpectedError")
    .mockImplementation(() => {
      throw new Error("report unavailable");
    });
  const calls: string[] = [];
  const originalFetch = globalThis.fetch;
  vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    calls.push(`${init?.method ?? "GET"} ${String(input)}`);
    return originalFetch(input, init);
  });
  server.use(
    http.get("/api/identity", () =>
      HttpResponse.json({ authenticated: true, accountScope: "a".repeat(64) }),
    ),
  );
  window.history.replaceState({}, "", "/?archived=invalid");
  render(<App />);
  await screen.findByRole("heading", { name: "This page could not load" });
  expect(report).toHaveBeenCalled();
  const navigation = screen.getByRole("navigation", {
    name: "Global navigation",
  });
  const before = [...calls];
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByRole("heading", { name: "This page could not load" });
  expect(screen.getByRole("navigation", { name: "Global navigation" })).toBe(
    navigation,
  );
  expect(calls).toEqual(before);
  expect(screen.getAllByRole("main")).toHaveLength(1);
  expect(screen.queryByText(/report unavailable/)).toBeNull();
  await userEvent.click(screen.getByRole("link", { name: "Guide" }));
  await screen.findByRole("heading", { name: "Guide" });
});

it("renders and explicitly resets the outer fallback without providers or telemetry", async () => {
  const report = vi
    .spyOn(reporting, "reportUnexpectedError")
    .mockImplementation(() => {
      throw new Error("report unavailable");
    });
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  renderFault.active = true;
  render(<App />);
  await screen.findByRole("heading", {
    name: "The control panel could not render",
  });
  expect(report).toHaveBeenCalled();
  expect(screen.getAllByRole("main")).toHaveLength(1);
  expect(screen.queryByRole("navigation")).toBeNull();
  expect(
    screen.queryByText(/private-stack|signed.invalid|report unavailable/),
  ).toBeNull();
  expect(
    screen
      .getByRole("link", { name: "Reload control panel" })
      .getAttribute("href"),
  ).toBe("/");
  renderFault.active = false;
  server.use(
    http.get("/api/identity", () => new HttpResponse(null, { status: 401 })),
  );
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByRole("heading", { name: "Welcome back" });
  consoleError.mockRestore();
});

it("shows a public not-found exit without requesting private data", async () => {
  const calls: string[] = [];
  server.use(
    http.all("/api/*", ({ request }) => {
      calls.push(request.url);
      return new HttpResponse(null, { status: 500 });
    }),
  );
  window.history.replaceState({}, "", "/missing-route");
  render(<App />);
  await screen.findByRole("heading", { name: "Page not found" });
  expect(screen.queryByRole("navigation")).toBeNull();
  expect(screen.getAllByRole("main")).toHaveLength(1);
  expect(
    screen.getByRole("link", { name: "Control panel" }).getAttribute("href"),
  ).toBe("/");
  expect(calls).toEqual([]);
});

it("recovers a root render fault with read-only reset and no private shell", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const report = vi
    .spyOn(reporting, "reportUnexpectedError")
    .mockImplementation(() => {
      throw new Error("report unavailable");
    });
  const calls: string[] = [];
  const originalFetch = globalThis.fetch;
  vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    calls.push(`${init?.method ?? "GET"} ${String(input)}`);
    return originalFetch(input, init);
  });
  server.use(
    http.get("/api/identity", () => new HttpResponse(null, { status: 401 })),
  );
  renderFault.root = true;
  render(<App />);
  await screen.findByRole("heading", { name: "This page could not load" });
  expect(report).toHaveBeenCalled();
  expect(screen.queryByRole("navigation")).toBeNull();
  expect(
    screen.queryByText(/private-root-stack|report unavailable/),
  ).toBeNull();
  expect(calls).toEqual([]);
  renderFault.root = false;
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByRole("heading", { name: "Welcome back" });
  expect(calls).toEqual(["GET /api/identity"]);
});

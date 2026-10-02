import { focusManager } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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
import { App } from "./app";

const server = setupServer(
  http.get("/api/projects", () =>
    HttpResponse.json({
      object: "list",
      data: [],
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
  vi.clearAllMocks();
  focusManager.setFocused(undefined);
  server.resetHandlers();
  window.history.replaceState({}, "", "/");
});
afterAll(() => server.close());

describe("control panel shell", () => {
  it("starts canonical Auth entry without collecting credentials and keeps the deep link", async () => {
    server.use(
      http.get("/api/identity", () =>
        HttpResponse.json({ authenticated: false }, { status: 401 }),
      ),
    );
    window.history.replaceState({}, "", "/getting-started?assistant=gemini");
    render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
    await screen.findByRole("status", { name: "Opening sign in" });
    const form = document.querySelector("form");
    await waitFor(() =>
      expect(HTMLFormElement.prototype.submit).toHaveBeenCalledTimes(1),
    );
    expect(screen.queryByRole("button")).toBeNull();
    expect(form?.getAttribute("method")).toBe("post");
    expect(form?.getAttribute("action")).toBe("/api/auth/start");
    expect(
      form?.querySelector<HTMLInputElement>('[name="returnPath"]')?.value,
    ).toBe("/getting-started?assistant=gemini");
    expect(screen.queryByLabelText("Email")).toBeNull();
    expect(screen.queryByLabelText("Password")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Projects" })).toBeNull();
  });

  it("forwards the old signup link to canonical Auth signup without duplicate fields", async () => {
    server.use(
      http.get("/api/identity", () =>
        HttpResponse.json({ authenticated: false }, { status: 401 }),
      ),
    );
    window.history.replaceState({}, "", "/signup");
    render(<App />);
    await screen.findByRole("status", { name: "Opening sign in" });
    const form = document.querySelector("form");
    await waitFor(() =>
      expect(HTMLFormElement.prototype.submit).toHaveBeenCalled(),
    );
    expect(form?.getAttribute("action")).toBe("/api/auth/start");
    expect(form?.querySelector<HTMLInputElement>('[name="mode"]')?.value).toBe(
      "signup",
    );
    expect(screen.queryByLabelText("Email")).toBeNull();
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

  it("suspends the old private view while a focused tab verifies a changed account", async () => {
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
    focusManager.setFocused(false);
    focusManager.setFocused(true);
    expect(
      await screen.findByRole("status", {
        name: "Checking your session",
      }),
    ).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Projects" })).toBeNull();
    release?.();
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

it("retains the private shell and collapse preference across navigation and same-account verification", async () => {
  server.use(
    http.get("/api/identity", () =>
      HttpResponse.json({
        authenticated: true,
        accountScope: "a".repeat(64),
      }),
    ),
  );
  render(<App />);
  const user = userEvent.setup();
  await screen.findByRole("heading", { name: "Projects" });
  const main = screen.getByRole("main");
  const sidebar = document.querySelector('[data-slot="sidebar"][data-state]');
  await user.click(screen.getByRole("link", { name: "Getting started" }));
  await screen.findByRole("heading", { name: "Getting started" });
  await user.click(screen.getByRole("button", { name: "Toggle Sidebar" }));
  expect(sidebar?.getAttribute("data-state")).toBe("collapsed");
  await user.click(screen.getByRole("link", { name: "All Projects" }));
  await screen.findByRole("heading", { name: "Projects" });
  expect(screen.getByRole("main")).toBe(main);
  expect(document.querySelector('[data-slot="sidebar"][data-state]')).toBe(
    sidebar,
  );
  expect(
    screen
      .getByRole("link", { name: "Projects", exact: true })
      .getAttribute("aria-current"),
  ).toBe("page");
  expect(screen.getAllByRole("main")).toHaveLength(1);
  const form = screen.getByRole("button", { name: "Sign out" }).closest("form");
  expect(form?.getAttribute("method")).toBe("post");
  expect(form?.getAttribute("action")).toBe("/api/sign-out");
  focusManager.setFocused(false);
  focusManager.setFocused(true);
  await screen.findByRole("heading", { name: "Projects" });
  await waitFor(() =>
    expect(
      document
        .querySelector('[data-slot="sidebar"][data-state]')
        ?.getAttribute("data-state"),
    ).toBe("collapsed"),
  );
  expect(document.cookie).not.toContain("sidebar_state");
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
    screen.getByRole("navigation", { name: "Projects navigation" }),
  ).toBeTruthy();
  expect(screen.getAllByRole("main")).toHaveLength(1);
  await userEvent.click(screen.getByRole("link", { name: "Getting started" }));
  await screen.findByRole("heading", { name: "Getting started" });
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

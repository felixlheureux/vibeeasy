import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { App } from "@/app/app";
import { assistantGuides, promptRecipes } from "./guides";

const server = setupServer(
  http.get("/api/identity", () =>
    HttpResponse.json({ authenticated: true, accountScope: "a".repeat(64) }),
  ),
);
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  server.resetHandlers();
  window.history.replaceState({}, "", "/");
});
afterAll(() => server.close());

it("redirects old bookmarks to the canonical Guide and exposes recurring prompts without setup", async () => {
  window.history.replaceState({}, "", "/getting-started");
  render(<App />);
  await screen.findByRole("heading", { name: "Guide", exact: true });
  await waitFor(() => expect(window.location.pathname).toBe("/guide"));
  expect(
    screen.queryByRole("button", { name: "Copy connection URL" }),
  ).toBeNull();
  const user = userEvent.setup();
  const clipboard = vi
    .spyOn(navigator.clipboard, "writeText")
    .mockResolvedValue();
  for (const recipe of promptRecipes) {
    await user.click(screen.getByText(recipe.title, { selector: "summary" }));
    await user.click(
      screen.getByRole("button", { name: `Copy prompt: ${recipe.title}` }),
    );
    expect(clipboard).toHaveBeenLastCalledWith(recipe.prompt);
    expect(
      screen.getByRole("button", { name: `Copy prompt: ${recipe.title}` })
        .textContent,
    ).toBe("Copied");
    expect(recipe.prompt).not.toMatch(
      /PROJECT\.md|workspace\.|projects\.|MCP|Sandbox|prj_/,
    );
    await user.click(screen.getByText(recipe.title, { selector: "summary" }));
  }
  expect(
    screen.getByRole("link", { name: "New Project" }).getAttribute("href"),
  ).toBe("/projects/new");
  expect(document.body.textContent).not.toMatch(
    /assistant creates|Create a new VibeEasy app/,
  );
  expect(screen.getByText(/Saving queues an update/)).toBeTruthy();
  await user.click(screen.getByRole("link", { name: "Help", exact: true }));
  await waitFor(() => expect(window.location.hash).toBe("#help"));
  await user.click(screen.getByText("My Working app is resting"));
  expect(screen.getByText(/it will start it when needed/)).toBeTruthy();
});

it("keeps copy failures inline and clears feedback on assistant replacement", async () => {
  window.history.replaceState({}, "", "/guide");
  render(<App />);
  const user = userEvent.setup();
  await user.click(await screen.findByText("Connect your AI assistant"));
  const clipboard = vi
    .spyOn(navigator.clipboard, "writeText")
    .mockRejectedValueOnce(new Error("denied"));
  await user.click(
    screen.getByRole("button", { name: "ChatGPT", exact: true }),
  );
  await user.click(screen.getByRole("button", { name: "Copy connection URL" }));
  await screen.findByText(/Could not copy/);
  let finish: (() => void) | undefined;
  clipboard.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  await user.click(screen.getByRole("button", { name: "Copy connection URL" }));
  await user.click(screen.getByRole("button", { name: "Claude", exact: true }));
  finish?.();
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Copy connection URL" }).textContent,
    ).toBe("Copy"),
  );
  for (const guide of assistantGuides) {
    await user.click(
      screen.getByRole("button", { name: guide.name, exact: true }),
    );
    expect(screen.getByText(guide.availability)).toBeTruthy();
    await user.click(
      screen.getByText("Advanced details and official setup guide"),
    );
    expect(
      screen
        .getByRole("link", { name: `Official ${guide.name} guide` })
        .getAttribute("href"),
    ).toBe(guide.source);
  }
});

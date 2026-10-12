import "@testing-library/jest-dom/vitest";
import { focusManager } from "@tanstack/react-query";
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { App } from "@/app/app";
import { assistantConnectionUrl } from "@/lib/env";
import { assistantGuides, guideHelp, promptRecipes } from "./guides";
import { buildNewProjectPrompt, buildProjectPrompt } from "./project-prompt";

function disclosure(title: string) {
  const summary = screen
    .getAllByText(title)
    .map((node) => node.closest("summary"))
    .find(Boolean);
  if (!summary) throw new Error(`Missing disclosure: ${title}`);
  return summary;
}

const server = setupServer(
  http.get("/api/identity", () =>
    HttpResponse.json({ authenticated: true, accountScope: "a".repeat(64) }),
  ),
);
const originalScroll = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  "scrollIntoView",
);
beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
  // jsdom has no layout/scrolling; compiled Chromium owns actual hash scroll.
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: () => {},
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  server.resetHandlers();
  window.history.replaceState({}, "", "/");
});
afterAll(() => {
  server.close();
  if (originalScroll)
    Object.defineProperty(
      HTMLElement.prototype,
      "scrollIntoView",
      originalScroll,
    );
  else Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
});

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
    expect(screen.getByText(recipe.description)).toBeVisible();
    expect(disclosure(recipe.title).parentElement).not.toHaveAttribute("open");
    await user.click(disclosure(recipe.title));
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
    await user.click(disclosure(recipe.title));
  }
  expect(
    screen.getByRole("link", { name: "New Project" }).getAttribute("href"),
  ).toBe("/projects/new");
  expect(screen.getByText(/Choose Let my AI set it up/)).toBeVisible();
  expect(
    promptRecipes.find((recipe) => recipe.id === "first-app")?.prompt,
  ).toBe(buildNewProjectPrompt());
  expect(
    promptRecipes.find((recipe) => recipe.id === "new-project")?.prompt,
  ).toBe(buildNewProjectPrompt());
  expect(
    promptRecipes.find((recipe) => recipe.id === "continue-project")?.prompt,
  ).toBe(buildProjectPrompt({ name: "<name>" }));
  expect(screen.getByText(/Saving queues an update/)).toBeTruthy();
  await user.click(screen.getByRole("link", { name: "Help", exact: true }));
  await waitFor(() => expect(window.location.hash).toBe("#help"));
  await user.click(screen.getByText("My Working app is resting"));
  expect(screen.getByText(/it will start Working when needed/)).toBeTruthy();
});

it("preserves every section bookmark and help answer with generic prompts", async () => {
  const scroll = vi.spyOn(HTMLElement.prototype, "scrollIntoView");
  window.history.replaceState({}, "", "/guide#build");
  render(<App />);
  await screen.findByRole("heading", { name: "Continue and review" });
  expect(window.location.hash).toBe("#build");
  await waitFor(() =>
    expect(scroll.mock.contexts).toContain(document.getElementById("build")),
  );
  expect(screen.getByText(/Guide prompts use placeholders/)).toBeVisible();
  const user = userEvent.setup();
  for (const name of ["Start", "Build", "Live", "Help"]) {
    const link = screen.getByRole("link", { name, exact: true });
    expect(link).toHaveAttribute("href", `/guide#${name.toLowerCase()}`);
    await user.click(link);
    await waitFor(() =>
      expect(window.location.hash).toBe(`#${name.toLowerCase()}`),
    );
    expect(document.getElementById(name.toLowerCase())).toBeTruthy();
  }
  for (const help of guideHelp) {
    await user.click(disclosure(help.title));
    expect(screen.getByText(help.answer)).toBeVisible();
  }
});

it("keeps a denied prompt selectable, permits repeated copy and fences departed feedback", async () => {
  window.history.replaceState({}, "", "/guide");
  const view = render(<App />);
  await screen.findByRole("heading", { name: "Guide", exact: true });
  const user = userEvent.setup();
  const write = vi
    .spyOn(navigator.clipboard, "writeText")
    .mockRejectedValueOnce(new Error("denied"));
  const recipe = promptRecipes[0];
  await user.click(disclosure(recipe.title));
  const copy = screen.getByRole("button", {
    name: `Copy prompt: ${recipe.title}`,
  });
  await user.click(copy);
  expect(screen.getByText(/Could not copy. Select the text/)).toBeVisible();
  expect(
    within(copy.parentElement?.parentElement ?? copy).getByText(recipe.prompt, {
      normalizer: (text) => text,
    }),
  ).toBeVisible();
  write.mockResolvedValueOnce();
  await user.click(copy);
  expect(write).toHaveBeenLastCalledWith(recipe.prompt);
  expect(copy).toHaveTextContent("Copied");
  let finish: (() => void) | undefined;
  write.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  await user.click(copy);
  expect(copy).toBeDisabled();
  view.unmount();
  await act(async () => {
    finish?.();
  });
  render(<App />);
  await screen.findByRole("heading", { name: "Guide", exact: true });
  await user.click(disclosure(recipe.title));
  expect(
    screen.getByRole("button", { name: `Copy prompt: ${recipe.title}` }),
  ).toHaveTextContent("Copy");
  expect(screen.queryByText(/Copied—/)).toBeNull();
});

it("keeps copy failures inline and clears feedback on assistant replacement", async () => {
  window.history.replaceState({}, "", "/guide");
  render(<App />);
  const user = userEvent.setup();
  await user.click(await screen.findByText("Connect your AI assistant"));
  const clipboard = vi
    .spyOn(navigator.clipboard, "writeText")
    .mockRejectedValueOnce(new Error("denied"));
  await user.click(screen.getByRole("radio", { name: "ChatGPT", exact: true }));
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
  await user.click(screen.getByRole("radio", { name: "Claude", exact: true }));
  finish?.();
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Copy connection URL" }).textContent,
    ).toBe("Copy"),
  );
  for (const guide of assistantGuides) {
    await user.click(
      screen.getByRole("radio", { name: guide.name, exact: true }),
    );
    expect(screen.getByText(guide.availability)).toBeTruthy();
    if (guide.openUrl) {
      const link = screen.getByRole("link", {
        name: guide.openLabel ?? `Open ${guide.name}`,
      });
      expect(link).toHaveAttribute("href", guide.openUrl);
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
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

it("renders current host setup and eligibility before steps without claiming authorization", async () => {
  window.history.replaceState({}, "", "/guide");
  render(<App />);
  const user = userEvent.setup();
  const clipboard = vi
    .spyOn(navigator.clipboard, "writeText")
    .mockResolvedValue();
  await user.click(await screen.findByText("Connect your AI assistant"));
  await user.click(screen.getByRole("radio", { name: "ChatGPT", exact: true }));
  expect(
    screen.getByRole("link", { name: "Open ChatGPT Plugins" }),
  ).toHaveAttribute("href", "https://chatgpt.com/plugins");
  expect(screen.getByText(/plus button → Add custom MCP server/)).toBeVisible();
  expect(screen.getByText(/switch from Chat to Work/)).toBeVisible();
  expect(document.body.textContent).not.toMatch(/developer mode/i);
  await user.click(screen.getByRole("button", { name: "Copy connection URL" }));
  expect(clipboard).toHaveBeenLastCalledWith(assistantConnectionUrl);
  await user.click(screen.getByRole("radio", { name: "Gemini", exact: true }));
  expect(
    screen.getByRole("button", { name: "Copy connection URL" }),
  ).toHaveTextContent("Copy");
  expect(screen.getByText(/These steps cover Spark/)).toBeVisible();
  const eligibility = screen.getByText(/Custom apps currently require/);
  for (const requirement of [
    "personal Google account",
    "age 18",
    "US location",
    "English",
    "Keep Activity on",
    "Google AI Pro or Ultra",
    "including Canada",
    "choose another assistant",
  ])
    expect(eligibility).toHaveTextContent(requirement);
  const step = screen.getByText(
    /On the Gemini website, open Settings → Connected Apps/,
  );
  expect(
    eligibility.compareDocumentPosition(step) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(
    screen.getByText(/Under Custom apps, choose Add a custom app/),
  ).toBeVisible();
  expect(
    screen.getByText(/Choose Switch to Spark in the sidebar/),
  ).toBeVisible();
  expect(screen.getByRole("link", { name: "Open Gemini" })).toHaveAttribute(
    "href",
    "https://gemini.google.com",
  );
  await user.click(screen.getByRole("radio", { name: "Claude", exact: true }));
  expect(
    screen.getByText(/organization accounts may need an owner/),
  ).toBeVisible();
  expect(screen.getByText(/Open Customize → Connectors/)).toBeVisible();
  expect(screen.getByRole("link", { name: "Open Claude" })).toHaveAttribute(
    "href",
    "https://claude.ai",
  );
  expect(
    screen.getByText(
      /Dashboard sign-in alone does not authorize your assistant/,
    ),
  ).toBeVisible();
  expect(
    screen.queryByText(/Connected|Authorized/, { exact: true }),
  ).toBeNull();
});

it("discards selected setup and pending prompt feedback when the verified account changes", async () => {
  let scope = "a";
  server.use(
    http.get("/api/identity", () =>
      HttpResponse.json({
        authenticated: true,
        accountScope: scope.repeat(64),
      }),
    ),
  );
  window.history.replaceState({}, "", "/guide");
  render(<App />);
  const user = userEvent.setup();
  await user.click(await screen.findByText("Connect your AI assistant"));
  await user.click(screen.getByRole("radio", { name: "Claude", exact: true }));
  const recipe = promptRecipes[0];
  await user.click(disclosure(recipe.title));
  let finish: (() => void) | undefined;
  vi.spyOn(navigator.clipboard, "writeText").mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  await user.click(
    screen.getByRole("button", { name: `Copy prompt: ${recipe.title}` }),
  );
  scope = "b";
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
  await waitFor(() => expect(screen.queryByRole("radio")).toBeNull());
  await act(async () => {
    finish?.();
  });
  await user.click(disclosure("Connect your AI assistant"));
  expect(
    screen.getByRole("radio", { name: "Claude", exact: true }),
  ).not.toBeChecked();
  await user.click(disclosure(recipe.title));
  expect(
    screen.getByRole("button", { name: `Copy prompt: ${recipe.title}` }),
  ).toHaveTextContent("Copy");
  expect(screen.queryByText(/Copied—/)).toBeNull();
});

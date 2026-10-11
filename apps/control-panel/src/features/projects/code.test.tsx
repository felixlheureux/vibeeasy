import "@testing-library/jest-dom/vitest";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { newId } from "@vibeeasy/contracts";
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { App } from "@/app/app";
import { downloadProjectSource } from "./api";

vi.mock("./api", async (original) => ({
  ...(await original<typeof import("./api")>()),
  downloadProjectSource: vi.fn(),
}));
const project = {
  id: newId("project"),
  object: "project",
  name: "Code fixture",
  slug: "code-fixture",
  database_enabled: false,
  development_state: "not_started",
  checkpoint_available: true,
  created_at: "2026-10-11T00:00:00Z",
  updated_at: "2026-10-11T00:00:00Z",
  last_activity_at: "2026-10-11T00:00:00Z",
};
let reads = 0;
const server = setupServer(
  http.get("/api/identity", () =>
    HttpResponse.json({ authenticated: true, accountScope: "a".repeat(64) }),
  ),
  http.get(`/api/projects/${project.id}`, () => {
    reads++;
    return HttpResponse.json(project);
  }),
);
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
  vi.clearAllMocks();
  reads = 0;
  window.history.replaceState({}, "", "/");
});
afterAll(() => server.close());

it("places Code beside Settings with one selected Project read and no automatic download", async () => {
  window.history.replaceState({}, "", `/projects/${project.id}/settings`);
  render(<App />);
  await screen.findByRole("heading", { name: "Database", exact: true });
  expect(
    screen.queryByRole("button", { name: "Download source code" }),
  ).toBeNull();
  const nav = screen.getByRole("navigation", { name: "Project sections" });
  expect(
    within(nav)
      .getAllByRole("link")
      .map((link) => link.textContent),
  ).toEqual(["Overview", "Deployments", "Settings", "Code"]);
  const code = within(nav).getByRole("link", { name: "Code", exact: true });
  expect(code).toHaveAttribute("href", `/projects/${project.id}/code`);
  await userEvent.click(code);
  await screen.findByRole("heading", { name: "Source code", exact: true });
  expect(code).toHaveAttribute("aria-current", "page");
  expect(
    screen.getByRole("button", { name: "Download source code" }),
  ).toBeEnabled();
  expect(
    screen.getByText(/Unsaved Working changes are not included/),
  ).toBeVisible();
  expect(reads).toBe(1);
  expect(downloadProjectSource).not.toHaveBeenCalled();
});

it("aborts pending source download when leaving Code and discards its late ZIP", async () => {
  window.history.replaceState({}, "", `/projects/${project.id}/code`);
  let signal!: AbortSignal;
  let finish!: (result: { blob: Blob; commit: string }) => void;
  vi.mocked(downloadProjectSource).mockImplementation((_id, input) => {
    signal = input;
    return new Promise((resolve) => {
      finish = resolve;
    });
  });
  const create = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:owned");
  try {
    render(<App />);
    await userEvent.click(
      await screen.findByRole("button", { name: "Download source code" }),
    );
    await waitFor(() => expect(downloadProjectSource).toHaveBeenCalledTimes(1));
    await userEvent.click(
      screen.getByRole("link", { name: "Settings", exact: true }),
    );
    await screen.findByRole("heading", { name: "Database", exact: true });
    expect(signal.aborted).toBe(true);
    finish({ blob: new Blob(["zip"]), commit: "a".repeat(40) });
    await userEvent.click(
      screen.getByRole("link", { name: "Code", exact: true }),
    );
    expect(
      await screen.findByRole("button", { name: "Download source code" }),
    ).toBeEnabled();
    expect(screen.queryByText(/Source ZIP prepared/)).toBeNull();
    expect(create).not.toHaveBeenCalled();
    expect(downloadProjectSource).toHaveBeenCalledTimes(1);
  } finally {
    create.mockRestore();
  }
});

it("keeps a denied direct Code link behind Project authorization without download", async () => {
  server.use(
    http.get(
      `/api/projects/${project.id}`,
      () => new HttpResponse(null, { status: 403 }),
    ),
  );
  window.history.replaceState({}, "", `/projects/${project.id}/code`);
  render(<App />);
  await screen.findByText(
    "This Project is unavailable or you do not have access.",
  );
  expect(
    screen.queryByRole("heading", { name: "Source code", exact: true }),
  ).toBeNull();
  expect(
    screen.queryByRole("button", { name: "Download source code" }),
  ).toBeNull();
  expect(downloadProjectSource).not.toHaveBeenCalled();
});

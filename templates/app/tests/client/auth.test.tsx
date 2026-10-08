import { createMemoryHistory } from "@tanstack/react-router";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import App from "../../src/client/app/app";

const auth = vi.hoisted(() => ({
  listeners: new Set<() => void>(),
  session: {
    data: null as null | { user: { id: string } },
    isPending: false,
    isRefetching: false,
    error: null as null | Error,
    refetch: vi.fn(),
  },
  signIn: vi.fn(),
  signOut: vi.fn(),
  signUp: vi.fn(),
}));
vi.mock("../../src/client/features/auth/client", async () => {
  const { useSyncExternalStore } = await import("react");
  return {
    authClient: {
      useSession: () =>
        useSyncExternalStore(
          (listener) => {
            auth.listeners.add(listener);
            return () => {
              auth.listeners.delete(listener);
            };
          },
          () => auth.session,
        ),
      signIn: { email: auth.signIn },
      signUp: { email: auth.signUp },
      signOut: auth.signOut,
    },
  };
});
beforeEach(() => {
  auth.session = {
    data: null,
    isPending: false,
    isRefetching: false,
    error: null,
    refetch: vi.fn(),
  };
  auth.signIn.mockReset();
  auth.signOut.mockReset();
  auth.signUp.mockReset();
});
function mount(path = "/login") {
  const history = createMemoryHistory({ initialEntries: [path] });
  const view = render(<App history={history} />);
  return { history, view, user: userEvent.setup() };
}
it("validates login, guards pending duplicates and hides raw auth failures", async () => {
  let resolve!: (value: unknown) => void;
  auth.signIn.mockImplementation(
    () =>
      new Promise((done) => {
        resolve = done;
      }),
  );
  const { user } = mount();
  await screen.findByRole("heading", { name: "Sign in" });
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Enter a valid email address.",
  );
  expect(auth.signIn).not.toHaveBeenCalled();
  await user.type(screen.getByLabelText("Email"), "a@app.test");
  await user.type(screen.getByLabelText("Password"), "password123");
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  expect(
    await screen.findByRole("button", { name: "Please wait…" }),
  ).toBeDisabled();
  const form = screen.getByLabelText("Password").closest("form");
  if (!form) throw new Error("Login form is required");
  fireEvent.submit(form);
  expect(auth.signIn).toHaveBeenCalledTimes(1);
  resolve({ error: { status: 401, message: "private database password123" } });
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Email or password is incorrect.",
  );
  expect(screen.queryByText(/private database/)).not.toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: "Create account" }),
  ).toBeInTheDocument();
});
it("validates signup and submits through the library without retaining credentials", async () => {
  auth.signUp.mockResolvedValue({ error: null });
  const { user, history } = mount("/signup");
  await screen.findByRole("heading", { name: "Create account" });
  await user.type(screen.getByLabelText("Name"), "  Ordinary  ");
  await user.type(screen.getByLabelText("Email"), "ordinary@app.test");
  await user.type(
    screen.getByLabelText("Password", { exact: true }),
    "password123",
  );
  await user.type(screen.getByLabelText("Confirm password"), "mismatch");
  await user.click(screen.getByRole("button", { name: "Create account" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Passwords must match.",
  );
  expect(auth.signUp).not.toHaveBeenCalled();
  await user.clear(screen.getByLabelText("Confirm password"));
  await user.type(screen.getByLabelText("Confirm password"), "password123");
  await user.click(screen.getByRole("button", { name: "Create account" }));
  await waitFor(() =>
    expect(auth.signUp).toHaveBeenCalledExactlyOnceWith({
      name: "Ordinary",
      email: "ordinary@app.test",
      password: "password123",
    }),
  );
  await waitFor(() => expect(history.location.pathname).toBe("/login"));
  expect(auth.session.refetch).toHaveBeenCalledTimes(1);
  expect(localStorage.length).toBe(0);
  expect(sessionStorage.length).toBe(0);
});
it("resolves sessions before protected content and replaces unauthenticated navigation", async () => {
  auth.session.isPending = true;
  const { history, view } = mount("/");
  expect(await screen.findByRole("status")).toHaveTextContent(
    "Checking session…",
  );
  expect(screen.queryByText("Notes")).not.toBeInTheDocument();
  act(() => {
    auth.session = { ...auth.session, isPending: false };
    for (const notify of auth.listeners) notify();
  });
  view.rerender(<App history={history} />);
  await screen.findByRole("heading", { name: "Sign in" });
  expect(history.location.pathname).toBe("/login");
  expect(history.location.state.__TSR_index).toBe(0);
});
it("shows authenticated Notes and logout, then removes protected content", async () => {
  auth.session.data = { user: { id: "a" } };
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ notes: [] }), {
        headers: { "Content-Type": "application/json" },
      }),
    ),
  );
  auth.signOut.mockImplementation(async () => {
    auth.session = { ...auth.session, data: null };
    for (const notify of auth.listeners) notify();
    return { error: null };
  });
  const { user } = mount("/");
  await screen.findByText("No notes yet. Add your first thought above.");
  await user.click(screen.getByRole("button", { name: "Sign out" }));
  await waitFor(() => expect(auth.signOut).toHaveBeenCalledTimes(1));
  expect(await screen.findByRole("heading", { name: "Sign in" })).toBeVisible();
  expect(screen.queryByText("Notes")).not.toBeInTheDocument();
});

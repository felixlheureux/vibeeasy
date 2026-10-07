import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { Notes } from "../../src/client/features/notes/notes";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
let queryClient: QueryClient;

function mount() {
  // Each interaction fixture owns its cache. Failed reads do not wait for retries.
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <Notes userId="test-user" />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}
afterEach(() => queryClient?.clear());

it("shows empty state and blocks invalid form submissions before HTTP", async () => {
  const fetch = vi.fn().mockResolvedValue(json({ notes: [] }));
  vi.stubGlobal("fetch", fetch);
  const user = mount();
  expect(
    await screen.findByText("No notes yet. Add your first thought above."),
  ).toBeVisible();
  await user.type(screen.getByRole("textbox"), "   ");
  await user.click(screen.getByRole("button", { name: "Add note" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Write a note first.",
  );
  expect(screen.getByRole("textbox")).toHaveAttribute("aria-invalid", "true");
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0][1].method).toBe("GET");
});

it("disables pending submission and renders only the authoritative refreshed note", async () => {
  let release!: (response: Response) => void;
  const pending = new Promise<Response>((resolve) => {
    release = resolve;
  });
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(json({ notes: [] }))
    .mockReturnValueOnce(pending)
    .mockResolvedValueOnce(
      json({ notes: [{ id: 1, text: "Authoritative saved note" }] }),
    );
  vi.stubGlobal("fetch", fetch);
  const user = mount();
  await screen.findByText("No notes yet. Add your first thought above.");
  await user.type(screen.getByRole("textbox"), "  Draft note  ");
  await user.click(screen.getByRole("button", { name: "Add note" }));
  expect(await screen.findByRole("button", { name: "Adding…" })).toBeDisabled();
  expect(screen.getByRole("textbox")).toBeDisabled();
  const form = screen.getByRole("textbox").closest("form");
  if (!form) throw new Error("The note input must belong to its form");
  fireEvent.submit(form);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(fetch.mock.calls[1][1]).toMatchObject({
    method: "POST",
    body: JSON.stringify({ text: "Draft note" }),
  });
  release(json({ note: { id: 1, text: "Acknowledged note" } }, 201));
  expect(await screen.findByText("Authoritative saved note")).toBeVisible();
  expect(screen.queryByText("Acknowledged note")).not.toBeInTheDocument();
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Add note" })).toBeEnabled(),
  );
  expect(screen.getByRole("textbox")).toHaveValue("");
  expect(fetch).toHaveBeenCalledTimes(3);
});

it("keeps input and offers inspection after a safe server failure without retrying writes", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(json({ notes: [] }))
    .mockResolvedValueOnce(
      json(
        { error: { code: "server_error", message: "private SQL detail" } },
        500,
      ),
    )
    .mockResolvedValueOnce(
      json({ notes: [{ id: 2, text: "Previously saved" }] }),
    );
  vi.stubGlobal("fetch", fetch);
  const user = mount();
  await screen.findByText("No notes yet. Add your first thought above.");
  await user.type(screen.getByRole("textbox"), "Keep this input");
  await user.click(screen.getByRole("button", { name: "Add note" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Could not confirm the save. Refresh notes before adding it again.",
  );
  expect(screen.queryByText(/private SQL/)).not.toBeInTheDocument();
  expect(screen.getByRole("textbox")).toHaveValue("Keep this input");
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Add note" })).toBeEnabled(),
  );
  expect(fetch).toHaveBeenCalledTimes(2);
  await user.click(screen.getByRole("button", { name: "Refresh notes" }));
  expect(await screen.findByText("Previously saved")).toBeVisible();
  expect(
    fetch.mock.calls.filter(([, options]) => options.method === "POST"),
  ).toHaveLength(1);
});

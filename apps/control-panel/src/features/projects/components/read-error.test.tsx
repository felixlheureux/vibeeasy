import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import {
  ApiFailure,
  ContractFailure,
  HttpFailure,
  MutationOutcomeUnknown,
} from "@/lib/api/client";
import { queryKeys } from "@/lib/query/keys";
import { ReadError } from "./read-error";

afterEach(cleanup);

it.each([new HttpFailure(503), new ContractFailure()])(
  "keeps read recovery explicit and local (%s)",
  async (error) => {
    const client = new QueryClient();
    const retry = vi.fn();
    const invalidate = vi.spyOn(client, "invalidateQueries");
    render(
      <QueryClientProvider client={client}>
        <ReadError error={error} retry={retry} resource="Deployment history" />
      </QueryClientProvider>,
    );
    expect(screen.getByRole("alert").textContent).toBe(
      "Deployment history could not be loaded. Try again.",
    );
    expect(retry).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(invalidate).not.toHaveBeenCalled();
    client.clear();
  },
);

it.each([401, 403, 404])(
  "keeps safe identity/permission classification (%s)",
  (status) => {
    const client = new QueryClient();
    const invalidate = vi.spyOn(client, "invalidateQueries");
    render(
      <QueryClientProvider client={client}>
        <ReadError error={new HttpFailure(status)} />
      </QueryClientProvider>,
    );
    expect(screen.getByRole("alert").textContent).toBe(
      status === 401
        ? "Your session expired. Sign in again."
        : "This Project is unavailable or you do not have access.",
    );
    expect(screen.queryByRole("button")).toBeNull();
    if (status === 401)
      expect(invalidate).toHaveBeenCalledExactlyOnceWith({
        queryKey: queryKeys.identity(),
      });
    else expect(invalidate).not.toHaveBeenCalled();
    client.clear();
  },
);

it("renders authorized explanation and support reference without inspect-first replay", () => {
  const client = new QueryClient();
  const error = new ApiFailure({
    type: "about:blank",
    status: 409,
    code: "workspace.outcome_unknown",
    title: "Unknown",
    detail: "Inspect current state.",
    retry: "inspect_first",
    error_id: "server-occurrence",
    explanation: {
      causes: [{ message: "The execution outcome could not be confirmed." }],
      incomplete: false,
    },
  });
  render(
    <QueryClientProvider client={client}>
      <ReadError error={error} retry={vi.fn()} />
    </QueryClientProvider>,
  );
  expect(
    screen.getByText("The execution outcome could not be confirmed."),
  ).toBeVisible();
  expect(screen.getByText("server-occurrence")).toBeVisible();
  expect(screen.getByText(/Check current Project state/)).toBeVisible();
  expect(screen.queryByRole("button")).toBeNull();
  client.clear();
});

it("does not expose arbitrary contract causes or offer an uncertain mutation retry", () => {
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <ReadError
        error={new MutationOutcomeUnknown(new Error("private-body-canary"))}
        retry={vi.fn()}
      />
    </QueryClientProvider>,
  );
  expect(screen.queryByRole("button")).toBeNull();
  expect(document.body.textContent).not.toContain("private-body-canary");
  client.clear();
});

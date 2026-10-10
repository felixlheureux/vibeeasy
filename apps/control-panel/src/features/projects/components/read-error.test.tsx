import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { ContractFailure, HttpFailure } from "@/lib/api/client";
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

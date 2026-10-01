import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { discardPrivateState } from "./isolation";
import { queryKeys } from "./keys";
import { isCurrentAccountScope } from "./scope";

describe("authenticated query lifetime", () => {
  it("discards a late old-account response before the next scope is used", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    let completeOld: ((value: string) => void) | undefined;
    const oldRead = client.fetchQuery({
      queryKey: [...queryKeys.private("account-a"), "example"],
      queryFn: () =>
        new Promise<string>((resolve) => {
          completeOld = resolve;
        }),
    });
    await discardPrivateState(client, () => true);
    client.setQueryData([...queryKeys.private("account-b"), "example"], "B");
    completeOld?.("A");
    await oldRead.catch(() => undefined);
    expect(
      client.getQueryData([...queryKeys.private("account-a"), "example"]),
    ).toBeUndefined();
    expect(
      client.getQueryData([...queryKeys.private("account-b"), "example"]),
    ).toBe("B");
    client.setQueryData(queryKeys.identity(), {
      authenticated: true,
      accountScope: "account-b",
    });
    expect(isCurrentAccountScope(client, "account-a", "account-a")).toBe(false);
    expect(isCurrentAccountScope(client, "account-b", "account-b")).toBe(true);
    let finishCheck: ((value: { accountScope: string }) => void) | undefined;
    const checking = client.fetchQuery({
      queryKey: queryKeys.identity(),
      queryFn: () =>
        new Promise<{ accountScope: string }>((resolve) => {
          finishCheck = resolve;
        }),
    });
    expect(isCurrentAccountScope(client, "account-b", "account-b")).toBe(false);
    finishCheck?.({ accountScope: "account-b" });
    await checking;
    expect(isCurrentAccountScope(client, "account-b", "account-b")).toBe(true);
    client.clear();
  });
});

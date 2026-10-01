import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { discardPrivateState } from "./isolation";
import { queryKeys } from "./keys";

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
    client.clear();
  });
});

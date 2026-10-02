import type { QueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query/keys";
import { identityQuery } from "./queries";

/** Inspect server truth after a successful or unknown mutation; never replay credentials. */
export async function inspectSessionChange(client: QueryClient) {
  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel("vibeeasy-dashboard-auth");
    channel.postMessage("changed");
    channel.close();
  }
  await client.invalidateQueries({ queryKey: queryKeys.identity() });
  return client.fetchQuery(identityQuery);
}

import { queryOptions } from "@tanstack/react-query";
import { browserConfig } from "@/lib/env";
import { queryKeys } from "@/lib/query/keys";
import { readIdentity } from "./api";

export const identityQuery = queryOptions({
  queryKey: queryKeys.identity(),
  queryFn: ({ signal }) => readIdentity(signal),
  staleTime: browserConfig.identityStaleMs,
  gcTime: browserConfig.inactiveRetentionMs,
  retry: false,
  refetchOnWindowFocus: true,
  refetchOnReconnect: true,
});

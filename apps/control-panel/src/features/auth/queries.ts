import { queryOptions } from "@tanstack/react-query";
import { readIdentity } from "./api";

export const identityQuery = queryOptions({
  queryKey: ["identity"] as const,
  queryFn: ({ signal }) => readIdentity(signal),
  retry: false,
  refetchOnWindowFocus: true,
  refetchInterval: 30_000,
});

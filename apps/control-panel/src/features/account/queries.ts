import { queryOptions } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query/keys";
import { readAccount } from "./api";

export function accountQuery(scope: string) {
  return queryOptions({
    queryKey: queryKeys.account(scope),
    queryFn: ({ signal }) => readAccount(signal),
    retry: false,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
}

import type { QueryClient } from "@tanstack/react-query";
import { queryKeys } from "./keys";

/** Cancels old work before removing private results and mutation callbacks. */
export async function discardPrivateState(
  queryClient: QueryClient,
  isCurrent: () => boolean,
): Promise<void> {
  await queryClient.cancelQueries({ queryKey: queryKeys.privateRoot() });
  if (!isCurrent()) return;
  queryClient.removeQueries({ queryKey: queryKeys.privateRoot() });
  queryClient.getMutationCache().clear();
}

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createRouter,
  type RouterHistory,
  RouterProvider,
} from "@tanstack/react-router";
import { useState } from "react";
import { routeTree } from "../routeTree.gen";

// Standard query defaults: 3 retries, stale immediately, 5-minute inactive GC,
// refetch stale reads on focus/reconnect. Writes never retry automatically.
export const createAppRouter = (history?: RouterHistory) =>
  createRouter({ routeTree, history });
type AppRouter = ReturnType<typeof createAppRouter>;
declare module "@tanstack/react-router" {
  interface Register {
    router: AppRouter;
  }
}

export default function App({ history }: { history?: RouterHistory } = {}) {
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { mutations: { retry: false } } }),
  );
  const [router] = useState(() => createAppRouter(history));
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { routeTree } from "../routeTree.gen";

// Standard query defaults: 3 retries, stale immediately, 5-minute inactive GC,
// refetch stale reads on focus/reconnect. Writes never retry automatically.
const queryClient = new QueryClient({
  defaultOptions: { mutations: { retry: false } },
});
const router = createRouter({ routeTree });
declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}

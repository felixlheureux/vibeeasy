import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import {
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { ControlPanelIdentitySchema } from "@vibeeasy/contracts";
import { createRoot } from "react-dom/client";
import "./style.css";

class SessionRequired extends Error {}

async function readIdentity(): Promise<boolean> {
  const response = await fetch("/api/identity", {
    credentials: "same-origin",
    cache: "no-store",
  });
  if (response.status === 401) throw new SessionRequired();
  if (!response.ok)
    throw new Error("Your session could not be checked. Try again.");
  ControlPanelIdentitySchema.parse(await response.json());
  return true;
}

function Shell() {
  const identity = useQuery({
    queryKey: ["identity"],
    queryFn: readIdentity,
    retry: false,
    refetchOnWindowFocus: true,
    refetchInterval: 30_000,
  });
  const loginFailed =
    new URLSearchParams(window.location.search).get("login") === "failed";
  return (
    <main className="shell">
      <p className="eyebrow">VibeEasy</p>
      <h1>
        {identity.isPending
          ? "Checking your session"
          : identity.isSuccess
            ? "Your workspace is ready"
            : identity.error instanceof SessionRequired
              ? "Sign in"
              : "Connection unavailable"}
      </h1>
      {identity.isPending && <p role="status">Checking access…</p>}
      {identity.isSuccess && (
        <>
          <p>You’re signed in. Your Projects will appear here soon.</p>
          <form method="post" action="/api/sign-out">
            <button type="submit">Sign out</button>
          </form>
        </>
      )}
      {identity.error instanceof SessionRequired && (
        <>
          <p>Sign in to continue to your control panel.</p>
          {loginFailed && (
            <p className="error" role="alert">
              Sign in failed. Check your email and password.
            </p>
          )}
          <form method="post" action="/api/sign-in" className="sign-in">
            <label>
              Email
              <input
                type="email"
                name="email"
                autoComplete="username"
                required
              />
            </label>
            <label>
              Password
              <input
                type="password"
                name="password"
                autoComplete="current-password"
                required
              />
            </label>
            <button type="submit">Sign in</button>
          </form>
        </>
      )}
      {identity.isError && !(identity.error instanceof SessionRequired) && (
        <>
          <p role="alert">{identity.error.message}</p>
          <button type="button" onClick={() => identity.refetch()}>
            Try again
          </button>
        </>
      )}
    </main>
  );
}

const rootRoute = createRootRoute({ component: Shell });
const indexRoute = createRoute({ getParentRoute: () => rootRoute, path: "/" });
const router = createRouter({ routeTree: rootRoute.addChildren([indexRoute]) });
declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, gcTime: 0 } },
});
const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Missing control-panel root element");
createRoot(rootElement).render(
  <QueryClientProvider client={queryClient}>
    <RouterProvider router={router} />
  </QueryClientProvider>,
);

import { createRootRoute, Outlet } from "@tanstack/react-router";
import { AppLogo } from "@/components/app-logo";
import { Logout, SessionProvider } from "@/features/auth/session";

export const Route = createRootRoute({ component: AppShell });
function AppShell() {
  return (
    <SessionProvider>
      <div className="mx-auto flex min-h-svh w-full max-w-3xl flex-col px-5 sm:px-8">
        <header className="flex items-center gap-3 py-8">
          <AppLogo className="size-8" />
          <span className="text-lg font-semibold tracking-tight">Untitled</span>
          <Logout />
        </header>
        <main id="main" className="flex-1 py-10 sm:py-16">
          <Outlet />
        </main>
        <footer className="py-6 text-sm text-muted-foreground">
          Room to make it yours.
        </footer>
      </div>
    </SessionProvider>
  );
}

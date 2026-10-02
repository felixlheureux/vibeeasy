import { useRouterState } from "@tanstack/react-router";
import { DashboardReturnPathSchema } from "@vibeeasy/contracts";
import { useEffect, useRef } from "react";
import { LogoLoader } from "@/components/logo-loader";

export function AuthEntry({ signup = false }: { signup?: boolean }) {
  const href = useRouterState({ select: (state) => state.location.href });
  const destination = DashboardReturnPathSchema.safeParse(signup ? "/" : href);
  const form = useRef<HTMLFormElement>(null);
  const started = useRef(false);
  useEffect(() => {
    // One native, same-origin POST per mount, including StrictMode effect replay.
    // The server owns the handoff and renders recoverable failures without retrying.
    if (started.current || !form.current) return;
    started.current = true;
    form.current.submit();
  }, []);
  return (
    <main id="main" className="grid min-h-dvh place-items-center">
      <LogoLoader label="Opening sign in" />
      <form ref={form} method="post" action="/api/auth/start" hidden>
        <input
          type="hidden"
          name="returnPath"
          value={destination.success ? destination.data : "/"}
        />
        {signup && <input type="hidden" name="mode" value="signup" />}
      </form>
    </main>
  );
}

import type { ReactNode } from "react";
import { Brand } from "./brand.js";

export function AuthLayout({
  children,
  brandHref = "/",
}: {
  children: ReactNode;
  brandHref?: string;
}) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 bg-background px-4 py-8 sm:p-10">
      <div className="flex w-full max-w-md flex-col gap-6">
        <a
          href={brandHref}
          className="flex min-h-11 items-center gap-2 self-center rounded-md font-medium outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
        >
          <Brand showMark={false} />
        </a>
        {children}
      </div>
    </main>
  );
}

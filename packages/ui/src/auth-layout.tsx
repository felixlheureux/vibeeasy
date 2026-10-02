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
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 bg-background p-6 md:p-10">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <a
          href={brandHref}
          className="flex items-center gap-2 self-center font-medium"
        >
          <Brand />
        </a>
        {children}
      </div>
    </main>
  );
}

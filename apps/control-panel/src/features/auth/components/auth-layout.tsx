import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Brand } from "@/components/brand";
import { FieldDescription } from "@/components/ui/field";

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 bg-muted p-6 md:p-10">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <Link
          to="/"
          className="flex items-center gap-2 self-center font-medium"
        >
          <Brand />
        </Link>
        {children}
      </div>
    </main>
  );
}

export function AuthTerms() {
  return (
    <FieldDescription className="px-6 text-center">
      By clicking continue, you agree to our{" "}
      <a href="#terms-of-service">Terms of Service</a> and{" "}
      <a href="#privacy-policy">Privacy Policy</a>.
    </FieldDescription>
  );
}

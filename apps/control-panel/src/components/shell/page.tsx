import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Brand } from "@/components/brand";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

export function ShellPage({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh px-4 py-8 sm:py-16">
      <Card className="mx-auto w-full max-w-lg">
        <CardHeader>
          <header>
            <Link
              to="/"
              className="text-sm font-semibold tracking-wide text-foreground underline-offset-4 hover:underline"
            >
              <Brand />
            </Link>
          </header>
        </CardHeader>
        <CardContent>
          <main id="main" className="space-y-5">
            {children}
          </main>
        </CardContent>
      </Card>
    </div>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { ShellPage } from "@/components/shell/page";
import { SessionView } from "@/features/auth/components/session-view";

const searchSchema = z.object({ login: z.enum(["failed"]).optional() });

export const Route = createFileRoute("/")({
  validateSearch: (search) => searchSchema.parse(search),
  component: function Home() {
    const { login } = Route.useSearch();
    return (
      <ShellPage>
        <SessionView loginFailed={login === "failed"} />
      </ShellPage>
    );
  },
});

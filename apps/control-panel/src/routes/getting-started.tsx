import { createFileRoute, Link } from "@tanstack/react-router";
import { SessionView } from "@/features/auth/components/session-view";
import { GettingStarted } from "@/features/getting-started/getting-started";

export const Route = createFileRoute("/getting-started")({
  component: function GettingStartedPage() {
    return (
      <SessionView loginFailed={false}>
        <h1 className="text-2xl font-semibold">Getting started</h1>
        <Link to="/" className="underline">
          All Projects
        </Link>
        <GettingStarted />
      </SessionView>
    );
  },
});

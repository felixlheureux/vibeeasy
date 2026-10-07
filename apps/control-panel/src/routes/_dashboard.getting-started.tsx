import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_dashboard/getting-started")({
  beforeLoad: () => {
    throw redirect({ to: "/guide", replace: true });
  },
});

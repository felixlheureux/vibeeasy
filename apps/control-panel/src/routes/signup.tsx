import { createFileRoute } from "@tanstack/react-router";
import { AuthEntry } from "@/features/auth/components/auth-entry";

export const Route = createFileRoute("/signup")({
  component: () => <AuthEntry signup />,
});

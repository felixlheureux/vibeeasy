import { createFileRoute } from "@tanstack/react-router";
import { CredentialsForm } from "@/features/auth/components/credentials-form";

export const Route = createFileRoute("/signup")({
  component: () => <CredentialsForm signup />,
});

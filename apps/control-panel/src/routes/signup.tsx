import { createFileRoute } from "@tanstack/react-router";
import { CredentialsForm } from "@/features/auth/components/credentials-form";

export const Route = createFileRoute("/signup")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { invite?: string | undefined } => ({
    invite: typeof search.invite === "string" ? search.invite : undefined,
  }),
  component: Signup,
});

function Signup() {
  const { invite } = Route.useSearch();
  return <CredentialsForm signup inviteToken={invite} />;
}

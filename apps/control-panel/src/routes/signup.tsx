import { createFileRoute } from "@tanstack/react-router";
import { AuthLayout } from "@/features/auth/components/auth-layout";
import { SignupForm } from "@/features/auth/components/signup-form";

export const Route = createFileRoute("/signup")({
  component: () => (
    <AuthLayout>
      <SignupForm />
    </AuthLayout>
  ),
});

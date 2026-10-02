import type { ReactNode } from "react";
import { AuthLayout } from "./auth-layout";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./card";
import { Field, FieldDescription, FieldGroup, FieldSeparator } from "./field";
import { type AuthProvider, SocialLogin } from "./social-login";

/** Credential presentation only; consumers own forms, state and navigation. */
export function AuthCredentialsLayout({
  signup = false,
  authenticated = false,
  children,
  error,
  brandHref = "/",
}: {
  signup?: boolean;
  authenticated?: boolean;
  children: ReactNode;
  error?: ReactNode;
  brandHref?: string;
}) {
  return (
    <AuthLayout brandHref={brandHref}>
      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader className="text-center">
            <CardTitle className="text-xl">
              <h1>
                {authenticated
                  ? "Continue to VibeEasy"
                  : signup
                    ? "Create your account"
                    : "Welcome back"}
              </h1>
            </CardTitle>
            <CardDescription>
              {authenticated
                ? "Your account is signed in. Continue when you’re ready."
                : signup
                  ? "Enter your email below to create your account"
                  : "Login with your Apple or Google account"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {error}
            {children}
          </CardContent>
        </Card>
        {!authenticated && (
          <FieldDescription className="px-6 text-center">
            By clicking continue, you agree to our{" "}
            <a href="#terms-of-service">Terms of Service</a> and{" "}
            <a href="#privacy-policy">Privacy Policy</a>.
          </FieldDescription>
        )}
      </div>
    </AuthLayout>
  );
}

export function AuthCredentialsFields({
  signup = false,
  authenticated = false,
  provider,
  onProvider,
  children,
  submit,
  switchLink,
}: {
  onProvider?: ((provider: AuthProvider) => void) | undefined;
  signup?: boolean;
  authenticated?: boolean;
  provider?: AuthProvider | undefined;
  children?: ReactNode;
  submit: ReactNode;
  switchLink?: ReactNode;
}) {
  return (
    <FieldGroup>
      {!signup && !authenticated && (
        <>
          <SocialLogin provider={provider} onProvider={onProvider} />
          <FieldSeparator className="*:data-[slot=field-separator-content]:bg-card">
            Or continue with
          </FieldSeparator>
        </>
      )}
      {children}
      <Field>
        {submit}
        {!authenticated && (
          <FieldDescription className="text-center">
            {signup ? "Already have an account? " : "Don't have an account? "}
            {switchLink}
          </FieldDescription>
        )}
      </Field>
    </FieldGroup>
  );
}

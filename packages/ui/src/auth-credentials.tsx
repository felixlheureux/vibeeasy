import type { ComponentProps, ReactNode } from "react";
import { AuthLayout } from "./auth-layout";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./card";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldSeparator,
} from "./field";
import { Input } from "./input";
import { type AuthProvider, SocialLogin } from "./social-login";

export const authCredentialFieldNames = ["email", "password"] as const;

/** Native Auth and SPA consumers bind behavior to the same credential fields. */
export function AuthCredentialField({
  name,
  signup = false,
  invalid = false,
  error,
  inputProps,
}: {
  name: (typeof authCredentialFieldNames)[number];
  signup?: boolean;
  invalid?: boolean;
  error?: ReactNode;
  inputProps?: Pick<
    ComponentProps<typeof Input>,
    "value" | "onChange" | "onBlur" | "disabled"
  >;
}) {
  const password = name === "password";
  return (
    <Field data-invalid={invalid}>
      <FieldLabel htmlFor={name}>{password ? "Password" : "Email"}</FieldLabel>
      <Input
        {...inputProps}
        id={name}
        name={name}
        type={password ? "password" : "email"}
        className="h-11"
        required
        placeholder={password ? undefined : "m@example.com"}
        autoComplete={
          password ? (signup ? "new-password" : "current-password") : "username"
        }
        aria-invalid={invalid}
        aria-describedby={
          invalid
            ? `${name}-error`
            : signup && password
              ? "password-description"
              : undefined
        }
      />
      {signup && password && (
        <FieldDescription id="password-description">
          Must be at least 8 characters long.
        </FieldDescription>
      )}
      {error}
    </Field>
  );
}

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
      <Card>
        <CardHeader className="gap-2">
          <CardTitle className="text-2xl font-semibold tracking-tight">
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
                ? "Create a VibeEasy account with your email and password. Closed-beta access is required."
                : "Sign in with your email and password to continue to VibeEasy."}
          </CardDescription>
        </CardHeader>
        <CardContent className="gap-6 [&_[role=alert]]:break-words">
          {error}
          {children}
        </CardContent>
      </Card>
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
      <Field className="[&_[data-slot=button]]:min-h-11">
        {submit}
        {!authenticated && (
          <FieldDescription className="text-center [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center [&_a]:rounded-sm [&_a]:font-medium [&_a]:text-foreground [&_a]:underline [&_a]:underline-offset-4 [&_a]:outline-none [&_a]:focus-visible:outline-2 [&_a]:focus-visible:outline-offset-2 [&_a]:focus-visible:outline-ring">
            {signup ? "Already have an account? " : "Don't have an account? "}
            {switchLink}
          </FieldDescription>
        )}
      </Field>
    </FieldGroup>
  );
}

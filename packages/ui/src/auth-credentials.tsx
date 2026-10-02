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
      <div className="flex items-center">
        <FieldLabel htmlFor={name}>
          {password ? "Password" : "Email"}
        </FieldLabel>
        {password && !signup && (
          <a
            href="#forgot-password"
            className="ml-auto text-sm underline-offset-4 hover:underline"
          >
            Forgot your password?
          </a>
        )}
      </div>
      <Input
        {...inputProps}
        id={name}
        name={name}
        type={password ? "password" : "email"}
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

import { AuthLayout } from "@vibeeasy/ui/auth-layout";
import { Button } from "@vibeeasy/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@vibeeasy/ui/card";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@vibeeasy/ui/field";
import { Input } from "@vibeeasy/ui/input";
import { renderToStaticMarkup } from "react-dom/server";

export function authFrame(body: string): string {
  return renderToStaticMarkup(
    <AuthLayout brandHref="/sign-in">
      <Card>
        <CardContent>
          <div
            className="flex flex-col gap-6"
            // biome-ignore lint/security/noDangerouslySetInnerHtml: Server-constructed escaped markup or React-rendered components only.
            dangerouslySetInnerHTML={{ __html: body }}
          />
        </CardContent>
      </Card>
    </AuthLayout>,
  );
}

export interface CredentialPresentation {
  signup?: boolean;
  query?: string;
  intent?: string;
  authenticated?: boolean;
  error?: boolean;
}

export function credentialMarkup({
  signup = false,
  query = "",
  intent,
  authenticated = false,
  error = false,
}: CredentialPresentation): string {
  const prefix = intent ? "/dashboard/" : "/";
  const continuation = intent ? `intent=${encodeURIComponent(intent)}` : query;
  return renderToStaticMarkup(
    <AuthLayout brandHref="/sign-in">
      <Card>
        <CardHeader className="text-center">
          <CardTitle className="text-xl">
            <h1>
              {authenticated
                ? "Continue to VibeEasy"
                : signup
                  ? "Create your account"
                  : "Sign in to VibeEasy"}
            </h1>
          </CardTitle>
          <CardDescription>
            {authenticated
              ? "Your account is signed in. Continue when you’re ready."
              : signup
                ? "Enter your email below to create your account"
                : "Enter your email and password to continue"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {error && (
            <p className="text-destructive" role="alert">
              {signup
                ? "Account creation could not continue. Check your details and closed-beta access, or sign in."
                : "Sign in failed. Check your email and password."}
            </p>
          )}
          <form
            method="post"
            action={`${prefix}${signup ? "sign-up" : "sign-in"}`}
          >
            <input
              type="hidden"
              name={intent ? "intent" : "oauth_query"}
              value={intent ?? query}
            />
            <FieldGroup>
              {!authenticated && (
                <>
                  <Field>
                    <FieldLabel htmlFor="email">Email</FieldLabel>
                    <Input
                      id="email"
                      name="email"
                      type="email"
                      required
                      autoComplete="username"
                      placeholder="m@example.com"
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="password">Password</FieldLabel>
                    <Input
                      id="password"
                      name="password"
                      type="password"
                      required
                      autoComplete={
                        signup ? "new-password" : "current-password"
                      }
                      aria-describedby={
                        signup ? "password-description" : undefined
                      }
                    />
                    {signup && (
                      <FieldDescription id="password-description">
                        Must be at least 8 characters long.
                      </FieldDescription>
                    )}
                  </Field>
                </>
              )}
              <Field>
                <Button type="submit">
                  {authenticated
                    ? "Continue"
                    : signup
                      ? "Create Account"
                      : "Sign in"}
                </Button>
                {!authenticated && (
                  <FieldDescription className="text-center">
                    {signup
                      ? "Already have an account? "
                      : "Don’t have an account? "}
                    <a
                      href={`${prefix}${signup ? "sign-in" : "sign-up"}${continuation ? `?${continuation}` : ""}`}
                    >
                      {signup ? "Sign in" : "Sign up"}
                    </a>
                  </FieldDescription>
                )}
              </Field>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </AuthLayout>,
  );
}

export function consentMarkup(
  client: string,
  scopes: readonly string[],
  query: string,
): string {
  return renderToStaticMarkup(
    <>
      <CardHeader className="px-0 text-center">
        <CardTitle className="text-xl">
          <h1>Authorize access</h1>
        </CardTitle>
        <CardDescription>
          <strong>{client}</strong> requests access to your VibeEasy account.
        </CardDescription>
      </CardHeader>
      <ul className="list-disc space-y-2 pl-5 text-sm">
        {scopes.map((scope) => (
          <li key={scope}>{scope}</li>
        ))}
      </ul>
      <form method="post" action="/consent">
        <input type="hidden" name="oauth_query" value={query} />
        <fieldset className="flex gap-3">
          <Button
            name="decision"
            value="approve"
            type="submit"
            className="flex-1"
          >
            Approve
          </Button>
          <Button
            name="decision"
            value="deny"
            type="submit"
            variant="outline"
            className="flex-1"
          >
            Deny
          </Button>
        </fieldset>
      </form>
    </>,
  );
}

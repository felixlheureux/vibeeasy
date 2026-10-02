import { Alert, AlertDescription } from "@vibeeasy/ui/alert";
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
  FieldSeparator,
} from "@vibeeasy/ui/field";
import { Input } from "@vibeeasy/ui/input";
import { SocialLogin } from "@vibeeasy/ui/social-login";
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
  provider?: "Apple" | "Google";
}

export function credentialMarkup({
  signup = false,
  query = "",
  intent,
  authenticated = false,
  error = false,
  provider,
}: CredentialPresentation): string {
  const prefix = intent ? "/dashboard/" : "/";
  const continuation = intent ? `intent=${encodeURIComponent(intent)}` : query;
  return renderToStaticMarkup(
    <AuthLayout brandHref="/sign-in">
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
            {error && (
              <Alert variant="destructive" role="alert">
                <AlertDescription>
                  {signup
                    ? "Account creation could not continue. Check your details and closed-beta access, or sign in."
                    : "Sign in failed. Check your email and password."}
                </AlertDescription>
              </Alert>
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
                {!authenticated && !signup && (
                  <>
                    <SocialLogin provider={provider} />
                    <FieldSeparator className="*:data-[slot=field-separator-content]:bg-card">
                      Or continue with
                    </FieldSeparator>
                  </>
                )}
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
                      <div className="flex items-center">
                        <FieldLabel htmlFor="password">Password</FieldLabel>
                        {!signup && (
                          <a
                            href="#forgot-password"
                            className="ml-auto text-sm underline-offset-4 hover:underline"
                          >
                            Forgot your password?
                          </a>
                        )}
                      </div>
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
                        : "Login"}
                  </Button>
                  {!authenticated && (
                    <FieldDescription className="text-center">
                      {signup
                        ? "Already have an account? "
                        : "Don't have an account? "}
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
        {!authenticated && (
          <FieldDescription className="px-6 text-center">
            By clicking continue, you agree to our{" "}
            <a href="#terms-of-service">Terms of Service</a> and{" "}
            <a href="#privacy-policy">Privacy Policy</a>.
          </FieldDescription>
        )}
      </div>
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

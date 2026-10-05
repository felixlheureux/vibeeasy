import type { ConsentDescription } from "@cloudflare/workers-oauth-provider";
import { Alert, AlertDescription } from "@vibeeasy/ui/alert";
import {
  AuthCredentialField,
  AuthCredentialsFields,
  AuthCredentialsLayout,
  authCredentialFieldNames,
} from "@vibeeasy/ui/auth-credentials";
import { AuthLayout } from "@vibeeasy/ui/auth-layout";
import { Button } from "@vibeeasy/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@vibeeasy/ui/card";
import type { AuthProvider } from "@vibeeasy/ui/social-login";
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
  authenticated?: boolean;
  error?: boolean;
  provider?: AuthProvider;
}

export function credentialMarkup({
  signup = false,
  query = "",
  authenticated = false,
  error = false,
  provider,
}: CredentialPresentation): string {
  return renderToStaticMarkup(
    <AuthCredentialsLayout
      signup={signup}
      authenticated={authenticated}
      brandHref="/sign-in"
      error={
        error && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>
              {signup
                ? "Account creation could not continue. Check your details and closed-beta access, or sign in."
                : "Sign in failed. Check your email and password."}
            </AlertDescription>
          </Alert>
        )
      }
    >
      <form method="post" action={signup ? "/sign-up" : "/sign-in"}>
        {/* Native implicit submission activates the first submit control.
            Keep Enter on the credential path ahead of optional provider buttons. */}
        <input type="submit" hidden tabIndex={-1} aria-hidden="true" />
        <input type="hidden" name="oauth_query" value={query} />
        <AuthCredentialsFields
          signup={signup}
          authenticated={authenticated}
          provider={provider}
          submit={
            <Button type="submit">
              {authenticated ? "Continue" : signup ? "Create Account" : "Login"}
            </Button>
          }
          switchLink={
            <a
              href={`${signup ? "/sign-in" : "/sign-up"}${query ? `?${query}` : ""}`}
            >
              {signup ? "Sign in" : "Sign up"}
            </a>
          }
        >
          {!authenticated &&
            authCredentialFieldNames.map((name) => (
              <AuthCredentialField key={name} name={name} signup={signup} />
            ))}
        </AuthCredentialsFields>
      </form>
    </AuthCredentialsLayout>,
  );
}

export function consentMarkup(
  details: ConsentDescription,
  scopes: readonly string[],
  handle: string,
): string {
  return renderToStaticMarkup(
    <>
      <CardHeader className="px-0 text-center">
        <CardTitle className="text-xl">
          <h1>Authorize access</h1>
        </CardTitle>
        <CardDescription>
          <strong>{details.clientName}</strong> requests access to your VibeEasy
          account.
        </CardDescription>
      </CardHeader>
      <p className="text-sm">
        {details.clientDomain ? (
          <>
            Published by <strong>{details.clientDomain}</strong>.
          </>
        ) : (
          "This client registered itself; its name is not verified."
        )}{" "}
        Access will be sent to <strong>{details.redirectHost}</strong>.
      </p>
      {details.redirectIsLoopback && (
        <p className="text-sm">
          This sends access to an application on your computer. Continue only if
          you started signing in from it.
        </p>
      )}
      <ul className="list-disc space-y-2 pl-5 text-sm">
        {scopes.map((scope) => (
          <li key={scope}>{scope}</li>
        ))}
      </ul>
      <form method="post" action="/consent">
        <input type="hidden" name="handle" value={handle} />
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

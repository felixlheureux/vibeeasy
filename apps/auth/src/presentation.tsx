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
import { loadingDocument } from "@vibeeasy/ui/loading-document";
import type { AuthProvider } from "@vibeeasy/ui/social-login";
import type { ReactNode } from "react";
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

function SignedInAccount({
  email,
  children,
}: {
  email: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-label="Signed-in account"
      className="flex flex-col gap-3 rounded-lg border bg-muted/50 p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="min-w-0 space-y-1 text-sm">
        <p className="text-muted-foreground">Signed in as</p>
        <p className="font-medium [overflow-wrap:anywhere]">{email}</p>
      </div>
      {children}
    </section>
  );
}

export interface CredentialPresentation {
  signup?: boolean;
  query?: string;
  authenticated?: boolean;
  accountEmail?: string;
  error?: boolean;
  provider?: AuthProvider;
}

export function credentialMarkup({
  signup = false,
  query = "",
  authenticated = false,
  accountEmail,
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
      {authenticated && accountEmail && (
        <SignedInAccount email={accountEmail}>
          <form method="post" action="/sign-out">
            <input type="hidden" name="oauth_query" value={query} />
            <Button
              type="submit"
              variant="outline"
              className="min-h-11 shrink-0"
            >
              Use another account
            </Button>
          </form>
        </SignedInAccount>
      )}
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
  account: { email: string; binding: string },
): string {
  return renderToStaticMarkup(
    <>
      <CardHeader className="px-0 text-center">
        <CardTitle className="text-xl">
          <h1>Authorize access</h1>
        </CardTitle>
        <CardDescription>
          Review this request before allowing access to your VibeEasy account.
        </CardDescription>
      </CardHeader>
      <SignedInAccount email={account.email}>
        <Button
          type="submit"
          form="oauth-consent"
          name="decision"
          value="switch"
          variant="outline"
          className="min-h-11 shrink-0"
        >
          Use another account
        </Button>
      </SignedInAccount>
      <dl className="space-y-4 text-sm">
        <div className="space-y-1">
          <dt className="text-muted-foreground">Requested by</dt>
          <dd className="font-medium [overflow-wrap:anywhere]">
            {details.clientName}
          </dd>
        </div>
        {details.clientDomain && (
          <div className="space-y-1">
            <dt className="text-muted-foreground">Published by</dt>
            <dd className="font-medium [overflow-wrap:anywhere]">
              {details.clientDomain}
            </dd>
          </div>
        )}
        <div className="space-y-1">
          <dt className="text-muted-foreground">Access will be sent to</dt>
          <dd className="font-medium [overflow-wrap:anywhere]">
            {details.redirectHost}
          </dd>
        </div>
      </dl>
      {(!details.clientDomain || details.redirectIsLoopback) && (
        <Alert
          role="note"
          className="border-status-warning-border bg-status-warning text-status-warning-foreground"
        >
          <AlertDescription className="space-y-3 text-status-warning-foreground">
            {!details.clientDomain && (
              <p>This client registered itself; its name is not verified.</p>
            )}
            {details.redirectIsLoopback && (
              <p>
                This sends access to an application on your computer. Continue
                only if you started signing in from it.
              </p>
            )}
          </AlertDescription>
        </Alert>
      )}
      <section aria-labelledby="consent-permissions" className="space-y-3">
        <h2 id="consent-permissions" className="text-sm font-medium">
          Requested permissions
        </h2>
        <ul className="list-disc space-y-2 pl-5 text-sm [overflow-wrap:anywhere]">
          {scopes.map((scope) => (
            <li key={scope}>{scope}</li>
          ))}
        </ul>
      </section>
      <form id="oauth-consent" method="post" action="/consent">
        <input type="hidden" name="handle" value={handle} />
        <input type="hidden" name="account_binding" value={account.binding} />
        <fieldset aria-label="Access decision" className="flex gap-3">
          <Button
            name="decision"
            value="approve"
            type="submit"
            className="min-h-11 flex-1"
          >
            Approve
          </Button>
          <Button
            name="decision"
            value="deny"
            type="submit"
            variant="outline"
            className="min-h-11 flex-1"
          >
            Deny
          </Button>
        </fieldset>
      </form>
    </>,
  );
}

export const pageHeaders = {
  "Cache-Control": "no-store",
  "Content-Security-Policy":
    "default-src 'none'; img-src 'self'; font-src 'self'; style-src 'self' 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  // Native POSTs need Origin; signed paths/queries must never enter Referer.
  "Referrer-Policy": "strict-origin",
  "X-Content-Type-Options": "nosniff",
};

export function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character] ?? character,
  );
}

export function page(
  title: string,
  body: string,
  continuation?: string,
  framed = false,
): Response {
  return new Response(
    continuation
      ? loadingDocument(continuation)
      : `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${continuation ? `<meta http-equiv="refresh" content="0;url=${escapeHtml(continuation)}">` : ""}<link rel="icon" type="image/svg+xml" sizes="any" href="/favicon.svg"><title>${escapeHtml(title)} · VibeEasy</title><link rel="stylesheet" href="/assets/ui.css"></head><body>${framed ? body : authFrame(body)}</body></html>`,
    {
      headers: { ...pageHeaders, "Content-Type": "text/html; charset=utf-8" },
    },
  );
}

export function credentialPage(options: CredentialPresentation): Response {
  return page(
    options.signup ? "Create your account" : "Sign in",
    credentialMarkup(options),
    undefined,
    true,
  );
}

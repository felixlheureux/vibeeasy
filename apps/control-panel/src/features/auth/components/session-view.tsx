import { useQuery } from "@tanstack/react-query";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { SessionRequired } from "../api";
import { identityQuery } from "../queries";

export function SessionView({ loginFailed }: { loginFailed: boolean }) {
  const identity = useQuery(identityQuery);
  if (identity.isPending)
    return (
      <>
        <h1 className="text-2xl font-semibold">Checking your session</h1>
        <p role="status" className="text-muted-foreground">
          Checking access…
        </p>
        <Skeleton className="h-8 w-full" />
      </>
    );
  if (identity.isSuccess)
    return (
      <>
        <h1 className="text-2xl font-semibold">You’re signed in</h1>
        <p className="text-muted-foreground">
          Your Projects will appear here soon.
        </p>
        <form method="post" action="/api/sign-out">
          <Button type="submit">Sign out</Button>
        </form>
      </>
    );
  if (identity.error instanceof SessionRequired)
    return (
      <>
        <h1 className="text-2xl font-semibold">Sign in</h1>
        <p className="text-muted-foreground">
          Sign in to continue to your control panel.
        </p>
        {loginFailed && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>
              Sign in failed. Check your email and password.
            </AlertDescription>
          </Alert>
        )}
        <form method="post" action="/api/sign-in" className="space-y-5">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="email">Email</FieldLabel>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="username"
                required
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="password">Password</FieldLabel>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
              <FieldDescription>
                Your password stays in the secure sign-in form.
              </FieldDescription>
            </Field>
          </FieldGroup>
          <Button type="submit" className="w-full">
            Sign in
          </Button>
        </form>
      </>
    );
  return (
    <>
      <h1 className="text-2xl font-semibold">Connection unavailable</h1>
      <Alert variant="destructive" role="alert">
        <AlertDescription>
          Your session could not be checked. Try again.
        </AlertDescription>
      </Alert>
      <Button type="button" onClick={() => void identity.refetch()}>
        Try again
      </Button>
    </>
  );
}

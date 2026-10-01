import { useForm } from "@tanstack/react-form";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import {
  type ControlPanelSignInInput,
  ControlPanelSignInSchema,
} from "@vibeeasy/contracts";
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ShellPage } from "@/components/shell/page";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldSeparator,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiFailure } from "@/lib/api/client";
import { reportUnexpectedError } from "@/lib/errors/report";
import { discardPrivateState } from "@/lib/query/isolation";
import { queryKeys } from "@/lib/query/keys";
import { AccountScopeProvider, isCurrentAccountScope } from "@/lib/query/scope";
import { SessionRequired } from "../api";
import { identityQuery } from "../queries";
import { AuthLayout, AuthTerms } from "./auth-layout";
import { SocialLogin } from "./social-login";

function SignInForm({ loginFailed }: { loginFailed: boolean }) {
  const formElement = useRef<HTMLFormElement>(null);
  const navigating = useRef(false);
  const form = useForm({
    defaultValues: {
      email: "",
      password: "",
    } satisfies ControlPanelSignInInput,
    validators: {
      onChange: ControlPanelSignInSchema,
      onSubmit: ControlPanelSignInSchema,
    },
    onSubmit: ({ value }) => {
      if (navigating.current || !formElement.current) return;
      // Parse at the transport boundary: Standard Schema validation does not
      // promise to return transformed values to the form callback.
      const credentials = ControlPanelSignInSchema.parse(value);
      navigating.current = true;
      const nativeForm = formElement.current;
      (nativeForm.elements.namedItem("email") as HTMLInputElement).value =
        credentials.email;
      (nativeForm.elements.namedItem("password") as HTMLInputElement).value =
        credentials.password;
      HTMLFormElement.prototype.submit.call(nativeForm);
    },
  });

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader className="text-center">
          <CardTitle className="text-xl">
            <h1>Welcome back</h1>
          </CardTitle>
          <CardDescription>
            Login with your Apple or Google account
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loginFailed && (
            <Alert variant="destructive" role="alert">
              <AlertDescription>
                Sign in failed. Check your email and password.
              </AlertDescription>
            </Alert>
          )}
          <form
            ref={formElement}
            method="post"
            action="/api/sign-in"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              if (!navigating.current) void form.handleSubmit();
            }}
          >
            <FieldGroup>
              <SocialLogin />
              <FieldSeparator className="*:data-[slot=field-separator-content]:bg-card">
                Or continue with
              </FieldSeparator>
              <form.Field
                name="email"
                validators={{
                  onBlur: ControlPanelSignInSchema.shape.email,
                  onChange: ControlPanelSignInSchema.shape.email,
                }}
              >
                {(field) => {
                  const invalid =
                    field.state.meta.isTouched &&
                    field.state.meta.errors.length > 0;
                  return (
                    <Field data-invalid={invalid}>
                      <FieldLabel htmlFor="email">Email</FieldLabel>
                      <Input
                        id="email"
                        name={field.name}
                        type="email"
                        placeholder="m@example.com"
                        required
                        autoComplete="username"
                        value={field.state.value}
                        onChange={(event) =>
                          field.handleChange(event.target.value)
                        }
                        onBlur={(event) => {
                          const target = event.relatedTarget;
                          // Submission marks fields touched; blur validation here can
                          // replace the button between pointer-down and click.
                          if (
                            target instanceof HTMLButtonElement &&
                            target.type === "submit" &&
                            target.form === formElement.current
                          )
                            return;
                          field.handleBlur();
                        }}
                        aria-invalid={invalid}
                        aria-describedby={invalid ? "email-error" : undefined}
                      />
                      {invalid && (
                        <FieldError
                          id="email-error"
                          errors={field.state.meta.errors}
                        />
                      )}
                    </Field>
                  );
                }}
              </form.Field>
              <form.Field
                name="password"
                validators={{
                  onBlur: ControlPanelSignInSchema.shape.password,
                  onChange: ControlPanelSignInSchema.shape.password,
                }}
              >
                {(field) => {
                  const invalid =
                    field.state.meta.isTouched &&
                    field.state.meta.errors.length > 0;
                  return (
                    <Field data-invalid={invalid}>
                      <div className="flex items-center">
                        <FieldLabel htmlFor="password">Password</FieldLabel>
                        <a
                          href="#forgot-password"
                          className="ml-auto text-sm underline-offset-4 hover:underline"
                        >
                          Forgot your password?
                        </a>
                      </div>
                      <Input
                        id="password"
                        name={field.name}
                        type="password"
                        required
                        autoComplete="current-password"
                        value={field.state.value}
                        onChange={(event) =>
                          field.handleChange(event.target.value)
                        }
                        onBlur={(event) => {
                          const target = event.relatedTarget;
                          // Keep the submit click intact while still validating
                          // ordinary field-to-field and field-to-page blur.
                          if (
                            target instanceof HTMLButtonElement &&
                            target.type === "submit" &&
                            target.form === formElement.current
                          )
                            return;
                          field.handleBlur();
                        }}
                        aria-invalid={invalid}
                        aria-describedby={
                          invalid ? "password-error" : undefined
                        }
                      />
                      {invalid && (
                        <FieldError
                          id="password-error"
                          errors={field.state.meta.errors}
                        />
                      )}
                    </Field>
                  );
                }}
              </form.Field>
              <Field>
                <Button type="submit">Login</Button>
                <FieldDescription className="text-center">
                  Don&apos;t have an account? <Link to="/signup">Sign up</Link>
                </FieldDescription>
              </Field>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
      <AuthTerms />
    </div>
  );
}

export function SessionView({
  loginFailed,
  children,
}: {
  loginFailed: boolean;
  children?: ReactNode;
}) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const identity = useQuery(identityQuery);
  const [activeScope, setActiveScope] = useState<string | null>(null);
  const activeScopeRef = useRef<string | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel("vibeeasy-dashboard-auth");
    channelRef.current = channel;
    channel.onmessage = () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.identity() });
    };
    return () => {
      channelRef.current = null;
      channel.close();
    };
  }, [queryClient]);

  useLayoutEffect(() => {
    const next = identity.isSuccess ? identity.data.accountScope : null;
    if (!identity.isSuccess && !(identity.error instanceof SessionRequired))
      return;
    if (next === activeScopeRef.current) return;
    activeScopeRef.current = next;
    let live = true;
    // Suspend private rendering before cancelling and discarding old work.
    setActiveScope(null);
    void (async () => {
      await discardPrivateState(queryClient, () => live);
      if (!live) return;
      await router.invalidate().catch(() => undefined);
      if (live) setActiveScope(next);
      channelRef.current?.postMessage("changed");
    })().catch((error: unknown) => {
      reportUnexpectedError(error, { boundary: "route" });
    });
    return () => {
      live = false;
    };
  }, [identity.isSuccess, identity.data, identity.error, queryClient, router]);

  if (
    identity.isPending ||
    identity.isFetching ||
    (identity.isSuccess && activeScope !== identity.data.accountScope)
  )
    return (
      <ShellPage>
        <h1 className="text-2xl font-semibold">Checking your session</h1>
        <p role="status" className="text-muted-foreground">
          Checking access…
        </p>
        <Skeleton className="h-8 w-full" />
      </ShellPage>
    );
  if (identity.isSuccess)
    return (
      <AccountScopeProvider
        value={{
          accountScope: identity.data.accountScope,
          isCurrent: () =>
            isCurrentAccountScope(
              queryClient,
              activeScopeRef.current,
              identity.data.accountScope,
            ),
        }}
      >
        <ShellPage>
          <nav aria-label="Dashboard" className="flex flex-wrap gap-4">
            <Link to="/" className="underline">
              Projects
            </Link>
            <Link to="/getting-started" className="underline">
              Getting started
            </Link>
          </nav>
          {children ?? (
            <h1 className="text-2xl font-semibold">You’re signed in</h1>
          )}
          <form method="post" action="/api/sign-out">
            <Button type="submit">Sign out</Button>
          </form>
        </ShellPage>
      </AccountScopeProvider>
    );
  if (identity.error instanceof SessionRequired)
    return (
      <AuthLayout>
        <SignInForm loginFailed={loginFailed} />
      </AuthLayout>
    );
  if (
    identity.error instanceof ApiFailure &&
    identity.error.problem.status === 403
  )
    return (
      <ShellPage>
        <h1 className="text-2xl font-semibold">Access unavailable</h1>
        <Alert variant="destructive" role="alert">
          <AlertDescription>
            Your account needs additional permission to open the control panel.
          </AlertDescription>
        </Alert>
      </ShellPage>
    );
  return (
    <ShellPage>
      <h1 className="text-2xl font-semibold">Connection unavailable</h1>
      <Alert variant="destructive" role="alert">
        <AlertDescription>
          Your session could not be checked. Try again.
        </AlertDescription>
      </Alert>
      <Button type="button" onClick={() => void identity.refetch()}>
        Try again
      </Button>
    </ShellPage>
  );
}

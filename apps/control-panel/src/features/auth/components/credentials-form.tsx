import { useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  ControlPanelSignInSchema,
  ControlPanelSignUpSchema,
} from "@vibeeasy/contracts";
import {
  AuthCredentialsFields,
  AuthCredentialsLayout,
} from "@vibeeasy/ui/auth-credentials";
import type { AuthProvider } from "@vibeeasy/ui/social-login";
import { useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MutationOutcomeUnknown } from "@/lib/api/client";
import { SessionRequired, signIn, signUp } from "../api";
import { inspectSessionChange } from "../session-change";

export function CredentialsForm({ signup = false }: { signup?: boolean }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const [failure, setFailure] = useState<"credentials" | "unknown" | null>(
    null,
  );
  const [provider, setProvider] = useState<AuthProvider | undefined>();
  const schema = signup ? ControlPanelSignUpSchema : ControlPanelSignInSchema;
  const inspect = async () => {
    await inspectSessionChange(client);
    if (signup) await navigate({ to: "/", search: {} });
  };
  const recover = async () => {
    try {
      await inspect();
    } catch (error) {
      if (error instanceof SessionRequired) setFailure("credentials");
    }
  };
  const form = useForm({
    defaultValues: { email: "", password: "" },
    validators: { onSubmit: schema, onChange: schema },
    onSubmit: async ({ value }) => {
      setFailure(null);
      let committed = false;
      try {
        await (signup ? signUp : signIn)(schema.parse(value));
        committed = true;
        form.resetField("password");
        await inspect();
      } catch (error) {
        form.resetField("password");
        if (committed || error instanceof MutationOutcomeUnknown) {
          setFailure("unknown");
          await recover();
        } else setFailure("credentials");
      }
    },
  });
  return (
    <AuthCredentialsLayout
      signup={signup}
      error={
        failure && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>
              {failure === "unknown"
                ? "Your session could not be confirmed. Check your session before trying again."
                : signup
                  ? "Account creation could not continue. Check your details and closed-beta access, or sign in."
                  : "Sign in failed. Check your email and password."}
              {failure === "unknown" && (
                <Button type="button" onClick={() => void recover()}>
                  Check session
                </Button>
              )}
            </AlertDescription>
          </Alert>
        )
      }
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!form.state.isSubmitting && failure !== "unknown")
            void form.handleSubmit();
        }}
      >
        <AuthCredentialsFields
          signup={signup}
          provider={provider}
          onProvider={setProvider}
          switchLink={
            signup ? (
              <Link to="/" search={{}}>
                Sign in
              </Link>
            ) : (
              <Link to="/signup">Sign up</Link>
            )
          }
          submit={
            <form.Subscribe selector={(state) => state.isSubmitting}>
              {(pending) => (
                <Button
                  type="submit"
                  disabled={pending || failure === "unknown"}
                >
                  {pending
                    ? "Please wait…"
                    : signup
                      ? "Create Account"
                      : "Login"}
                </Button>
              )}
            </form.Subscribe>
          }
        >
          {(["email", "password"] as const).map((name) => (
            <form.Field
              key={name}
              name={name}
              validators={{ onChange: schema.shape[name] }}
            >
              {(field) => {
                const invalid =
                  field.state.meta.isTouched &&
                  field.state.meta.errors.length > 0;
                return (
                  <Field data-invalid={invalid}>
                    <FieldLabel htmlFor={name}>
                      {name === "email" ? "Email" : "Password"}
                    </FieldLabel>
                    <Input
                      id={name}
                      name={name}
                      type={name === "email" ? "email" : "password"}
                      autoComplete={
                        name === "email"
                          ? "username"
                          : signup
                            ? "new-password"
                            : "current-password"
                      }
                      value={field.state.value}
                      onChange={(event) =>
                        field.handleChange(event.target.value)
                      }
                      onBlur={field.handleBlur}
                      aria-invalid={invalid}
                      aria-describedby={
                        invalid
                          ? `${name}-error`
                          : signup && name === "password"
                            ? "password-description"
                            : undefined
                      }
                    />
                    {signup && name === "password" && (
                      <FieldDescription id="password-description">
                        Must be at least 8 characters long.
                      </FieldDescription>
                    )}
                    {invalid && (
                      <FieldError
                        id={`${name}-error`}
                        errors={field.state.meta.errors}
                      />
                    )}
                  </Field>
                );
              }}
            </form.Field>
          ))}
        </AuthCredentialsFields>
      </form>
    </AuthCredentialsLayout>
  );
}

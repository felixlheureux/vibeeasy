import { useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  ControlPanelSignInSchema,
  ControlPanelSignUpSchema,
} from "@vibeeasy/contracts";
import {
  AuthCredentialField,
  AuthCredentialsFields,
  AuthCredentialsLayout,
  authCredentialFieldNames,
} from "@vibeeasy/ui/auth-credentials";
import type { AuthProvider } from "@vibeeasy/ui/social-login";
import { useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { MutationOutcomeUnknown } from "@/lib/api/client";
import { SessionRequired, signIn, signUp } from "../api";
import { inspectSessionChange } from "../session-change";

export function CredentialsForm({
  signup = false,
  inviteToken,
}: {
  signup?: boolean;
  inviteToken?: string | undefined;
}) {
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
        if (signup) {
          await signUp(
            ControlPanelSignUpSchema.parse({
              ...value,
              invite_token: inviteToken,
            }),
          );
        } else await signIn(ControlPanelSignInSchema.parse(value));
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
          {authCredentialFieldNames.map((name) => (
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
                  <AuthCredentialField
                    name={name}
                    signup={signup}
                    invalid={invalid}
                    inputProps={{
                      value: field.state.value,
                      onChange: (event) =>
                        field.handleChange(event.target.value),
                      onBlur: field.handleBlur,
                    }}
                    error={
                      invalid && (
                        <FieldError
                          id={`${name}-error`}
                          errors={field.state.meta.errors}
                        />
                      )
                    }
                  />
                );
              }}
            </form.Field>
          ))}
        </AuthCredentialsFields>
      </form>
    </AuthCredentialsLayout>
  );
}

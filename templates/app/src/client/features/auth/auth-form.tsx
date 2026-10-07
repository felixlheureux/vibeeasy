import { useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { Link, Navigate, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PUBLIC_SIGNUP_ENABLED } from "../../../shared/auth-policy";
import {
  AUTH_EMAIL_LIMIT,
  AUTH_NAME_LIMIT,
  AUTH_PASSWORD_LIMIT,
  LoginInputSchema,
  SignupInputSchema,
} from "../../../shared/contracts/auth";
import { authClient } from "./client";
import { useAppSession } from "./session";

function authMessage(status?: number, signup = false) {
  if (status === 429) return "Too many attempts. Try again later.";
  if (signup && !PUBLIC_SIGNUP_ENABLED) return "Public signup is closed.";
  if (status === 401 || status === 403)
    return "Email or password is incorrect.";
  return "Could not complete the request. Try again.";
}
export function AuthForm({ signup = false }: { signup?: boolean }) {
  const navigate = useNavigate();
  const session = useAppSession();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const form = useForm({
    defaultValues: { name: "", email: "", password: "", confirmPassword: "" },
    onSubmit: async ({ value, formApi }) => {
      const parsed = signup
        ? SignupInputSchema.safeParse(value)
        : LoginInputSchema.safeParse({
            email: value.email,
            password: value.password,
          });
      if (!parsed.success) {
        setError(parsed.error.issues[0].message);
        return;
      }
      setError(null);
      try {
        const result = signup
          ? await authClient.signUp.email({
              name: value.name.trim(),
              email: value.email,
              password: value.password,
            })
          : await authClient.signIn.email({
              email: value.email,
              password: value.password,
            });
        if (result.error) {
          setError(authMessage(result.error.status, signup));
          return;
        }
        await queryClient.cancelQueries();
        queryClient.clear();
        formApi.reset();
        await session.refetch();
        await navigate({ to: "/", replace: true });
      } catch {
        setError(authMessage());
      }
    },
  });
  if (signup && !PUBLIC_SIGNUP_ENABLED)
    return (
      <section className="space-y-4">
        <h1 className="text-3xl font-semibold">Public signup is closed</h1>
        <p className="text-muted-foreground">
          Contact the application owner for an account.
        </p>
        <Link to="/login">Back to sign in</Link>
      </section>
    );
  if (session.data && !session.isPending && !session.error)
    return <Navigate to="/" replace />;
  const fields = signup
    ? (["name", "email", "password", "confirmPassword"] as const)
    : (["email", "password"] as const);
  return (
    <section className="mx-auto max-w-sm space-y-6">
      <h1 className="text-3xl font-semibold">
        {signup ? "Create account" : "Sign in"}
      </h1>
      <form
        noValidate
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!form.state.isSubmitting) void form.handleSubmit();
        }}
      >
        {fields.map((name) => (
          <form.Field key={name} name={name}>
            {(field) => (
              <div className="space-y-2">
                <Label htmlFor={name}>
                  {name === "confirmPassword"
                    ? "Confirm password"
                    : name[0].toUpperCase() + name.slice(1)}
                </Label>
                <form.Subscribe selector={(state) => state.isSubmitting}>
                  {(pending) => (
                    <Input
                      id={name}
                      name={name}
                      type={
                        name.includes("assword")
                          ? "password"
                          : name === "email"
                            ? "email"
                            : "text"
                      }
                      autoComplete={
                        name.includes("assword")
                          ? signup
                            ? "new-password"
                            : "current-password"
                          : name === "email"
                            ? "username"
                            : "name"
                      }
                      maxLength={
                        name.includes("assword")
                          ? AUTH_PASSWORD_LIMIT
                          : name === "email"
                            ? AUTH_EMAIL_LIMIT
                            : AUTH_NAME_LIMIT
                      }
                      value={field.state.value}
                      onChange={(event) =>
                        field.handleChange(event.target.value)
                      }
                      onBlur={field.handleBlur}
                      disabled={pending}
                      aria-describedby={error ? "auth-error" : undefined}
                    />
                  )}
                </form.Subscribe>
              </div>
            )}
          </form.Field>
        ))}
        {error && (
          <p id="auth-error" role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(pending) => (
            <Button type="submit" disabled={pending} className="w-full">
              {pending ? "Please wait…" : signup ? "Create account" : "Sign in"}
            </Button>
          )}
        </form.Subscribe>
      </form>
      {!signup && PUBLIC_SIGNUP_ENABLED && (
        <Link to="/signup">Create account</Link>
      )}
      {signup && <Link to="/login">Back to sign in</Link>}
    </section>
  );
}

import { useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { ControlPanelChangePasswordSchema } from "@vibeeasy/contracts";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { panelVariants, SectionHeader } from "@/components/shell/content";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { inspectSessionChange } from "@/features/auth/session-change";
import {
  ApiFailure,
  HttpFailure,
  MutationOutcomeUnknown,
} from "@/lib/api/client";
import { queryKeys } from "@/lib/query/keys";
import { useAccountScope } from "@/lib/query/scope";
import { changePassword, revokeOtherSessions } from "./api";

const passwordFormSchema = ControlPanelChangePasswordSchema.extend({
  confirm_password: z.string(),
}).refine((value) => value.new_password === value.confirm_password, {
  path: ["confirm_password"],
  message: "Passwords must match.",
});
const fields = [
  ["current_password", "Current password", "current-password"],
  ["new_password", "New password", "new-password"],
  ["confirm_password", "Confirm new password", "new-password"],
] as const;
type Feedback = "success" | "rejected" | "unknown" | null;

export function SecurityPage() {
  const client = useQueryClient();
  const scope = useAccountScope();
  const [passwordFeedback, setPasswordFeedback] = useState<Feedback>(null);
  const [sessionFeedback, setSessionFeedback] = useState<Feedback>(null);
  const [sessionPending, setSessionPending] = useState(false);
  const active = useRef(false);
  const busy = useRef(false);
  const pendingRequest = useRef<AbortController | null>(null);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      pendingRequest.current?.abort();
    };
  }, []);
  const current = () => active.current && scope.isCurrent();
  const inspect = async () => {
    try {
      await inspectSessionChange(client);
      if (current())
        await client.invalidateQueries({
          queryKey: queryKeys.account(scope.accountScope),
        });
    } catch {
      // Identity owns session recovery; an inspection cannot certify a password change.
    }
  };
  const expired = (error: unknown) =>
    (error instanceof HttpFailure && error.status === 401) ||
    (error instanceof ApiFailure && error.problem.code === "auth.required");
  const form = useForm({
    defaultValues: {
      current_password: "",
      new_password: "",
      confirm_password: "",
    },
    validators: { onSubmit: passwordFormSchema, onChange: passwordFormSchema },
    onSubmit: async ({ value }) => {
      if (busy.current || passwordFeedback === "unknown" || !current()) return;
      busy.current = true;
      const controller = new AbortController();
      pendingRequest.current = controller;
      setPasswordFeedback(null);
      try {
        await changePassword(
          {
            current_password: value.current_password,
            new_password: value.new_password,
          },
          controller.signal,
        );
        if (!current()) return;
        form.reset();
        setPasswordFeedback("success");
        await inspect();
      } catch (error) {
        if (!current()) return;
        form.reset();
        setPasswordFeedback(
          error instanceof MutationOutcomeUnknown ? "unknown" : "rejected",
        );
        if (error instanceof MutationOutcomeUnknown || expired(error))
          await inspect();
      } finally {
        busy.current = false;
        pendingRequest.current = null;
      }
    },
  });
  const revoke = async () => {
    if (busy.current || !current()) return;
    busy.current = true;
    const controller = new AbortController();
    pendingRequest.current = controller;
    setSessionPending(true);
    setSessionFeedback(null);
    try {
      await revokeOtherSessions(controller.signal);
      if (!current()) return;
      setSessionFeedback("success");
      await inspect();
    } catch (error) {
      if (!current()) return;
      setSessionFeedback(
        error instanceof MutationOutcomeUnknown ? "unknown" : "rejected",
      );
      if (error instanceof MutationOutcomeUnknown || expired(error))
        await inspect();
    } finally {
      busy.current = false;
      pendingRequest.current = null;
      if (active.current) setSessionPending(false);
    }
  };
  return (
    <div className={panelVariants()}>
      <section aria-labelledby="password-heading" className="space-y-5">
        <SectionHeader
          heading={
            <h2 id="password-heading" className="text-base font-semibold">
              Password
            </h2>
          }
        >
          <p
            id="password-description"
            className="text-sm text-muted-foreground"
          >
            Changing your password also signs out your other sessions. You stay
            signed in here.
          </p>
        </SectionHeader>
        <form
          noValidate
          aria-describedby="password-description"
          className="w-full space-y-5 border-t pt-5"
          onSubmit={(event) => {
            event.preventDefault();
            if (
              !form.state.isSubmitting &&
              !busy.current &&
              passwordFeedback !== "unknown"
            )
              void form.handleSubmit();
          }}
        >
          {fields.map(([name, label, autocomplete]) => (
            <form.Field key={name} name={name}>
              {(field) => {
                const invalid =
                  field.state.meta.isTouched &&
                  field.state.meta.errors.length > 0;
                return (
                  <Field data-invalid={invalid} className="max-w-sm">
                    <FieldLabel htmlFor={name}>{label}</FieldLabel>
                    <Input
                      id={name}
                      name={name}
                      type="password"
                      autoComplete={autocomplete}
                      required
                      value={field.state.value}
                      onChange={(event) =>
                        field.handleChange(event.target.value)
                      }
                      onBlur={field.handleBlur}
                      aria-invalid={invalid}
                      aria-describedby={invalid ? `${name}-error` : undefined}
                    />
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
          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(pending) => (
              <div className="space-y-2">
                <Button
                  type="submit"
                  disabled={
                    pending || sessionPending || passwordFeedback === "unknown"
                  }
                  aria-describedby={
                    passwordFeedback === "unknown"
                      ? "password-result"
                      : pending || sessionPending
                        ? "password-wait"
                        : undefined
                  }
                >
                  {pending ? "Changing password…" : "Change password"}
                </Button>
                {(pending || sessionPending) && (
                  <p
                    id="password-wait"
                    role="status"
                    className="text-sm text-muted-foreground"
                  >
                    {pending
                      ? "Wait for this change to finish before taking another security action."
                      : "Wait for other sessions to be signed out before changing your password."}
                  </p>
                )}
              </div>
            )}
          </form.Subscribe>
          {passwordFeedback && (
            <div
              id="password-result"
              className="space-y-1 rounded-md border bg-muted/50 p-3 text-sm"
              role={passwordFeedback === "success" ? "status" : "alert"}
            >
              <p className="font-medium">
                {passwordFeedback === "success"
                  ? "Password updated"
                  : passwordFeedback === "unknown"
                    ? "Change unconfirmed"
                    : "Password not changed"}
              </p>
              <p>
                {passwordFeedback === "success"
                  ? "Password changed. Your other sessions were signed out."
                  : passwordFeedback === "unknown"
                    ? "Your password change could not be confirmed. Do not keep retrying blindly. Sign in with your new password to check before starting another change."
                    : "Password change was rejected. Check your current password and new password, then try again."}
              </p>
            </div>
          )}
        </form>
      </section>
      <Separator />
      <section aria-labelledby="sessions-heading" className="space-y-4">
        <SectionHeader
          heading={
            <h2 id="sessions-heading" className="text-base font-semibold">
              Other sessions
            </h2>
          }
        >
          <p
            id="sessions-description"
            className="text-sm text-muted-foreground"
          >
            Sign out VibeEasy on your other browsers and devices. You stay
            signed in here; those sessions will need to sign in again.
          </p>
        </SectionHeader>
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(pending) => (
            <div className="space-y-2">
              <Button
                type="button"
                variant="outline"
                disabled={pending || sessionPending}
                aria-describedby={
                  pending || sessionPending
                    ? "sessions-description sessions-wait"
                    : "sessions-description"
                }
                onClick={() => void revoke()}
              >
                {sessionPending
                  ? "Signing out other sessions…"
                  : "Sign out other sessions"}
              </Button>
              {(pending || sessionPending) && (
                <p id="sessions-wait" className="text-sm text-muted-foreground">
                  {sessionPending
                    ? "Wait for this action to finish before taking another security action."
                    : "Wait for your password change to finish before signing out other sessions."}
                </p>
              )}
            </div>
          )}
        </form.Subscribe>
        {sessionFeedback && (
          <div
            className="space-y-1 rounded-md border bg-muted/50 p-3 text-sm"
            role={sessionFeedback === "success" ? "status" : "alert"}
          >
            <p className="font-medium">
              {sessionFeedback === "success"
                ? "Sessions signed out"
                : sessionFeedback === "unknown"
                  ? "Sign-out unconfirmed"
                  : "Sessions not signed out"}
            </p>
            <p>
              {sessionFeedback === "success"
                ? "Other sessions signed out."
                : sessionFeedback === "unknown"
                  ? "Signing out other sessions could not be confirmed. Check your current session before explicitly trying again."
                  : "Other sessions could not be signed out. Check your session and try again."}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

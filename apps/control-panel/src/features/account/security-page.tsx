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
      <section aria-labelledby="password-heading" className="space-y-4">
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
            Change your password. Changing it also signs out your other
            sessions.
          </p>
        </SectionHeader>
        <form
          noValidate
          aria-describedby="password-description"
          className="w-full max-w-sm space-y-5"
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
                  <Field data-invalid={invalid}>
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
              <Button
                type="submit"
                disabled={
                  pending || sessionPending || passwordFeedback === "unknown"
                }
              >
                {pending ? "Changing password…" : "Change password"}
              </Button>
            )}
          </form.Subscribe>
          {passwordFeedback && (
            <p
              className="text-sm"
              role={passwordFeedback === "success" ? "status" : "alert"}
            >
              {passwordFeedback === "success"
                ? "Password changed. Your other sessions were signed out."
                : passwordFeedback === "unknown"
                  ? "Your password change could not be confirmed. Do not keep retrying blindly. Sign in with your new password to check before starting another change."
                  : "Password change was rejected. Check your current password and new password, then try again."}
            </p>
          )}
        </form>
      </section>
      <Separator />
      <section aria-labelledby="sessions-heading" className="space-y-3">
        <SectionHeader
          heading={
            <h2 id="sessions-heading" className="text-base font-semibold">
              Sessions
            </h2>
          }
        >
          <p className="text-sm text-muted-foreground">
            Signed in somewhere else? Sign out your other sessions while staying
            signed in here.
          </p>
        </SectionHeader>
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(pending) => (
            <Button
              type="button"
              variant="outline"
              disabled={pending || sessionPending}
              onClick={() => void revoke()}
            >
              {sessionPending
                ? "Signing out other sessions…"
                : "Sign out other sessions"}
            </Button>
          )}
        </form.Subscribe>
        {sessionFeedback && (
          <p
            className="text-sm"
            role={sessionFeedback === "success" ? "status" : "alert"}
          >
            {sessionFeedback === "success"
              ? "Other sessions signed out."
              : sessionFeedback === "unknown"
                ? "Signing out other sessions could not be confirmed. Check your current session before explicitly trying again."
                : "Other sessions could not be signed out. Check your session and try again."}
          </p>
        )}
      </section>
    </div>
  );
}

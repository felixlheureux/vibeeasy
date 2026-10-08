import { useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import {
  type ProjectAccountCreate,
  ProjectAccountCreateSchema,
  type ProjectAccountStatus,
  type ProjectAccountTarget,
} from "@vibeeasy/contracts";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  ApiFailure,
  HttpFailure,
  MutationOutcomeUnknown,
} from "@/lib/api/client";
import { queryKeys } from "@/lib/query/keys";
import { useAccountScope } from "@/lib/query/scope";
import { createProjectFirstUser, resetProjectFirstUserPassword } from "../api";

const createFormSchema = ProjectAccountCreateSchema.omit({
  password: true,
}).extend({ confirm: z.boolean() });
const resetFormSchema = z.object({
  email: z.string(),
  name: z.string(),
  confirm: z
    .boolean()
    .refine(Boolean, "Confirm that you want to replace the password."),
});
type Attempt = {
  mode: "create" | "reset";
  input: ProjectAccountCreate;
  version?: number | undefined;
};

// Locked credential invariant: 24 cryptographic bytes -> 32 unpadded base64url characters.
function generatePassword() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return ProjectAccountCreateSchema.shape.password.parse(
    btoa(String.fromCharCode(...bytes))
      .replaceAll("+", "-")
      .replaceAll("/", "_"),
  );
}

export function AccountCredentials({
  projectId,
  target,
  status,
  email,
  inspect,
  disabled = false,
}: {
  projectId: string;
  target: ProjectAccountTarget;
  status: ProjectAccountStatus;
  email: string;
  inspect: () => Promise<ProjectAccountStatus | undefined>;
  disabled?: boolean;
}) {
  const scope = useAccountScope();
  const client = useQueryClient();
  const [mode, setMode] = useState<"create" | "reset" | null>(null);
  const [phase, setPhase] = useState<
    "editing" | "pending" | "unknown" | "retry" | "success"
  >("editing");
  const [feedback, setFeedback] = useState("");
  const [credentials, setCredentials] = useState<{
    email: string;
    password: string;
  } | null>(null);
  const attempt = useRef<Attempt | null>(null);
  const controller = useRef<AbortController | null>(null);
  const busy = useRef(false);
  const active = useRef(false);
  const outcome = useRef<HTMLParagraphElement>(null);
  const actionButton = useRef<HTMLButtonElement>(null);
  const formStart = useRef<HTMLInputElement>(null);
  const previousMode = useRef<typeof mode>(null);
  useEffect(() => {
    if (mode) formStart.current?.focus();
    else if (previousMode.current) actionButton.current?.focus();
    previousMode.current = mode;
  }, [mode]);
  const current = () => active.current && scope.isCurrent();
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      controller.current?.abort();
      attempt.current = null;
    };
  }, []);

  const inspectUnknown = async () => {
    // Neither email nor a changed recovery version is same-operation password proof.
    try {
      const result = await inspect();
      if (!current()) return;
      if (
        attempt.current?.mode === "create" &&
        result?.state === "available" &&
        result.capability
      ) {
        setPhase("retry");
        setFeedback(
          "No account exists now. You may explicitly retry the same credentials.",
        );
      } else {
        setPhase("unknown");
        setFeedback(
          "The password outcome is unknown. Account status cannot confirm this password. Keep the pending password and verify it in the app before starting another operation.",
        );
      }
    } catch {
      if (current()) {
        setPhase("unknown");
        setFeedback(
          "The password outcome is unknown. Account status is unavailable; do not submit again blindly.",
        );
      }
    }
  };
  const send = async (pending: Attempt) => {
    if (busy.current || !current() || disabled) return;
    busy.current = true;
    const request = new AbortController();
    controller.current = request;
    setPhase("pending");
    setFeedback("");
    setCredentials(null);
    try {
      const result =
        pending.mode === "create"
          ? await createProjectFirstUser(
              projectId,
              target,
              pending.input,
              request.signal,
            )
          : await resetProjectFirstUserPassword(
              projectId,
              target,
              {
                password: pending.input.password,
                expected_version: pending.version ?? 0,
              },
              request.signal,
            );
      if (!current()) return;
      if (result?.state === "unknown") throw new MutationOutcomeUnknown();
      if (result) {
        attempt.current = null;
        setPhase("editing");
        setFeedback(
          result.state === "conflict"
            ? "The account changed. Check status before starting another operation."
            : "Accounts are unavailable. Check status before continuing.",
        );
        await inspect();
        return;
      }
      setCredentials({
        email: pending.input.email,
        password: pending.input.password,
      });
      attempt.current = null;
      form.reset();
      setPhase("success");
      setFeedback(
        pending.mode === "create"
          ? "Account created. Save this password now; it will not be shown again."
          : "Password reset. Save this password now; it will not be shown again.",
      );
      outcome.current?.focus();
      // A failed refresh cannot turn an acknowledged password write into failure.
      try {
        await inspect();
      } catch {
        /* Status read owns its error UI. */
      }
    } catch (error) {
      if (!current()) return;
      if (
        error instanceof MutationOutcomeUnknown ||
        (error instanceof ApiFailure &&
          (error.problem.retry === "inspect_first" ||
            error.problem.status >= 500))
      ) {
        setPhase("unknown");
        await inspectUnknown();
      } else {
        attempt.current = null;
        setPhase("editing");
        const code =
          error instanceof HttpFailure
            ? error.status
            : error instanceof ApiFailure
              ? error.problem.status
              : undefined;
        if (code === 401)
          void client.invalidateQueries({ queryKey: queryKeys.identity() });
        setFeedback(
          code === 403 || code === 404
            ? "This Project is unavailable or you do not have access."
            : code === 401
              ? "Your session expired. Sign in again."
              : "The request was rejected. Check your details and account status.",
        );
      }
    } finally {
      controller.current = null;
      busy.current = false;
    }
  };
  const form = useForm({
    defaultValues: { email, name: "", confirm: false },
    validators: {
      onSubmit: mode === "reset" ? resetFormSchema : createFormSchema,
    },
    onSubmit: async ({ value }) => {
      if (
        busy.current ||
        phase !== "editing" ||
        !mode ||
        !current() ||
        disabled ||
        (mode === "create" ? !canCreate : !canReset)
      )
        return;
      let password: string;
      try {
        password = generatePassword();
      } catch {
        setFeedback(
          "Could not generate a secure password. No request was sent.",
        );
        return;
      }
      const input =
        mode === "create"
          ? ProjectAccountCreateSchema.parse({
              email: value.email,
              name: value.name,
              password,
            })
          : { email: status.email ?? "", name: "", password };
      if (
        mode === "reset" &&
        (status.recovery?.state !== "ready" ||
          status.recovery.version === undefined)
      )
        return;
      const pending: Attempt = {
        mode,
        input,
        version: status.recovery?.version,
      };
      attempt.current = pending;
      await send(pending);
    },
  });
  const clear = () => {
    if (busy.current) return;
    attempt.current = null;
    setCredentials(null);
    setFeedback("");
    setPhase("editing");
    setMode(null);
    form.reset();
  };
  const canCreate =
    !disabled && status.capability && status.state === "available";
  const canReset =
    !disabled &&
    status.capability &&
    status.state === "created" &&
    status.recovery?.state === "ready" &&
    status.recovery.version !== undefined;
  const open = (next: "create" | "reset") => {
    clear();
    form.setFieldValue(
      "email",
      next === "create" ? email : (status.email ?? ""),
    );
    setMode(next);
  };
  return (
    <div className="space-y-3">
      {!mode && (
        <>
          <Button
            type="button"
            variant="secondary"
            ref={actionButton}
            disabled={!canCreate && !canReset}
            onClick={() => open(canCreate ? "create" : "reset")}
          >
            {status.state === "created"
              ? "Reset first user password"
              : target === "live"
                ? "Create first Live user"
                : "Create first user"}
          </Button>
          {status.state === "created" && !canReset && (
            <p className="text-sm">
              Password recovery is unavailable or its outcome is unknown.
            </p>
          )}
        </>
      )}
      {mode && phase === "editing" && (
        <form
          noValidate
          className="max-w-sm space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!busy.current && !form.state.isSubmitting)
              void form.handleSubmit();
          }}
        >
          {mode === "create" ? (
            (["name", "email"] as const).map((name) => (
              <form.Field key={name} name={name}>
                {(field) => {
                  const id = `${target}-account-${name}`;
                  const invalid =
                    field.state.meta.isTouched &&
                    field.state.meta.errors.length > 0;
                  return (
                    <Field data-invalid={invalid}>
                      <FieldLabel htmlFor={id}>
                        {name === "email" ? "Email" : "Name"}
                      </FieldLabel>
                      <Input
                        ref={name === "name" ? formStart : undefined}
                        id={id}
                        type={name === "email" ? "email" : "text"}
                        autoComplete={name}
                        required
                        value={field.state.value}
                        onChange={(event) =>
                          field.handleChange(event.target.value)
                        }
                        onBlur={field.handleBlur}
                        aria-invalid={invalid}
                        aria-describedby={invalid ? `${id}-error` : undefined}
                      />
                      {invalid && (
                        <FieldError
                          id={`${id}-error`}
                          errors={field.state.meta.errors}
                        />
                      )}
                    </Field>
                  );
                }}
              </form.Field>
            ))
          ) : (
            <form.Field name="confirm">
              {(field) => (
                <Field>
                  <label
                    className="flex items-start gap-2 break-words"
                    htmlFor={`${target}-reset-confirm`}
                  >
                    <input
                      ref={formStart}
                      id={`${target}-reset-confirm`}
                      type="checkbox"
                      checked={field.state.value}
                      onChange={(event) =>
                        field.handleChange(event.target.checked)
                      }
                      onBlur={field.handleBlur}
                      aria-describedby={`${target}-confirm-error`}
                    />
                    <span className="min-w-0 break-words">
                      Replace the password for{" "}
                      {status.email ?? "the first user"}?
                    </span>
                  </label>
                  <FieldError
                    id={`${target}-confirm-error`}
                    errors={field.state.meta.errors}
                  />
                </Field>
              )}
            </form.Field>
          )}
          <div className="flex flex-wrap gap-2">
            <form.Subscribe selector={(state) => state.isSubmitting}>
              {(pending) => (
                <Button
                  type="submit"
                  disabled={
                    pending || (mode === "create" ? !canCreate : !canReset)
                  }
                >
                  {mode === "create" ? "Create account" : "Reset password"}
                </Button>
              )}
            </form.Subscribe>
            <Button type="button" variant="outline" onClick={clear}>
              Cancel
            </Button>
          </div>
        </form>
      )}
      {phase === "pending" && <p role="status">Saving account credentials…</p>}
      <p
        ref={outcome}
        tabIndex={-1}
        role="status"
        className="text-sm outline-none"
      >
        {feedback}
      </p>
      {(phase === "unknown" || phase === "retry") && (
        <>
          <Button
            type="button"
            variant="outline"
            onClick={async () => {
              if (busy.current) return;
              busy.current = true;
              try {
                await inspectUnknown();
              } finally {
                busy.current = false;
              }
            }}
          >
            Check account status
          </Button>
          {phase === "retry" && (
            <Button
              type="button"
              onClick={() => {
                if (attempt.current) void send(attempt.current);
              }}
            >
              Retry same credentials
            </Button>
          )}
          {phase === "unknown" && attempt.current && (
            <div className="space-y-2">
              <p className="text-sm">
                Pending password for manual verification (unconfirmed):
              </p>
              <code className="block break-all select-all">
                {attempt.current.input.password}
              </code>
            </div>
          )}
        </>
      )}
      {phase === "unknown" && (
        <Button
          type="button"
          variant="outline"
          className="h-auto min-h-9 whitespace-normal text-left"
          onClick={clear}
        >
          I verified in the app; discard pending password
        </Button>
      )}
      {credentials && (
        <div className="space-y-2">
          <p className="break-all">{credentials.email}</p>
          <code className="block break-all select-all">
            {credentials.password}
          </code>
          <Button
            type="button"
            variant="outline"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(
                  `Email: ${credentials.email}\nPassword: ${credentials.password}`,
                );
                if (current())
                  setFeedback(
                    "Credentials copied. Save this password now; it will not be shown again.",
                  );
              } catch {
                if (current())
                  setFeedback(
                    "Could not copy credentials. Select and copy the email and password manually.",
                  );
              }
            }}
          >
            Copy credentials
          </Button>
          <Button type="button" variant="outline" onClick={clear}>
            Dismiss credentials
          </Button>
        </div>
      )}
    </div>
  );
}

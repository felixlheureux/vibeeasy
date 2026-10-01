import { useForm } from "@tanstack/react-form";
import { Link } from "@tanstack/react-router";
import { ControlPanelSignUpSchema } from "@vibeeasy/contracts";
import { useState } from "react";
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
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { AuthTerms } from "./auth-layout";

export function SignupForm() {
  const [submitted, setSubmitted] = useState(false);
  const form = useForm({
    defaultValues: { email: "", password: "" },
    validators: {
      onChange: ControlPanelSignUpSchema,
      onSubmit: ControlPanelSignUpSchema,
    },
    onSubmit: () => setSubmitted(true),
  });

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader className="text-center">
          <CardTitle className="text-xl">
            <h1>Create your account</h1>
          </CardTitle>
          <CardDescription>
            Enter your email below to create your account
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void form.handleSubmit();
            }}
          >
            <FieldGroup>
              {(["email", "password"] as const).map((name) => (
                <form.Field
                  key={name}
                  name={name}
                  validators={{
                    onBlur: ControlPanelSignUpSchema.shape[name],
                    onChange: ControlPanelSignUpSchema.shape[name],
                  }}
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
                          type={name}
                          required
                          placeholder={
                            name === "email" ? "m@example.com" : undefined
                          }
                          autoComplete={
                            name === "email" ? "email" : "new-password"
                          }
                          value={field.state.value}
                          onChange={(event) => {
                            setSubmitted(false);
                            field.handleChange(event.target.value);
                          }}
                          onBlur={(event) => {
                            const target = event.relatedTarget;
                            if (
                              target instanceof HTMLButtonElement &&
                              target.type === "submit" &&
                              target.form === event.currentTarget.form
                            )
                              return;
                            field.handleBlur();
                          }}
                          aria-invalid={invalid}
                          aria-describedby={
                            [
                              name === "password" ? "password-description" : "",
                              invalid ? `${name}-error` : "",
                            ]
                              .filter(Boolean)
                              .join(" ") || undefined
                          }
                        />
                        {name === "password" && (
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
              <Field>
                <Button type="submit">Create Account</Button>
                {submitted && (
                  <FieldDescription role="status">
                    Account registration is not available yet.
                  </FieldDescription>
                )}
                <FieldDescription className="text-center">
                  Already have an account? <Link to="/">Sign in</Link>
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

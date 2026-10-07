import { z } from "zod";
// App-owned ingress bounds; password limits match the pinned provider defaults.
export const AUTH_REQUEST_BODY_BYTES = 4096;
export const AUTH_EMAIL_LIMIT = 254;
export const AUTH_NAME_LIMIT = 100;
export const AUTH_PASSWORD_LIMIT = 128;
export const AUTH_NEW_PASSWORD_MIN_LENGTH = 8;

export const LoginInputSchema = z.strictObject({
  email: z.email("Enter a valid email address.").max(AUTH_EMAIL_LIMIT),
  password: z
    .string()
    .min(1, "Enter your password.")
    .max(AUTH_PASSWORD_LIMIT, "Keep passwords to 128 characters."),
});
export const SignupInputSchema = LoginInputSchema.extend({
  name: z.string().trim().min(1, "Enter your name.").max(AUTH_NAME_LIMIT),
  password: z
    .string()
    .min(AUTH_NEW_PASSWORD_MIN_LENGTH, "Use at least 8 characters.")
    .max(AUTH_PASSWORD_LIMIT),
  confirmPassword: z.string(),
}).refine((value) => value.password === value.confirmPassword, {
  path: ["confirmPassword"],
  message: "Passwords must match.",
});

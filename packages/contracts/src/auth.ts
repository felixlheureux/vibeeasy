import { z } from "zod";

/** Maximum encoded request body accepted by either sign-in ingress. */
export const MAX_SIGN_IN_REQUEST_BYTES = 8192;

/** Stable opaque account scope from a fresh Platform session check. */
export const ControlPanelIdentitySchema = z.object({
  authenticated: z.literal(true),
  accountScope: z.string().regex(/^[0-9a-f]{64}$/),
});

/** Read-only account data; separate from the PII-minimal identity resource. */
export const ControlPanelAccountSchema = z.object({ email: z.email() });
export type ControlPanelAccount = z.infer<typeof ControlPanelAccountSchema>;

/** Existing email/password request accepted by the session facade. */
export const ControlPanelSignInSchema = z.object({
  email: z.email(),
  password: z.string().min(1, "Enter your password"),
});

/** Canonical interactive signup credentials; Auth owns registration. */
export const ControlPanelSignUpSchema = ControlPanelSignInSchema.extend({
  password: z.string().min(8, "Must be at least 8 characters long."),
  invite_token: z.string().min(1).max(MAX_SIGN_IN_REQUEST_BYTES).optional(),
}).strict();
export type ControlPanelSignUpInput = z.input<typeof ControlPanelSignUpSchema>;

/** Better Auth's configured default ceiling; password bytes are never normalized. */
export const ControlPanelChangePasswordSchema = z
  .object({
    current_password: ControlPanelSignInSchema.shape.password.max(128),
    new_password: ControlPanelSignUpSchema.shape.password.max(128),
  })
  .strict();
export type ControlPanelChangePasswordInput = z.input<
  typeof ControlPanelChangePasswordSchema
>;

export const ControlPanelRevokeOtherSessionsSchema = z.object({}).strict();

/** Fieldless session revocation still has bounded, explicit JSON framing. */
export const SessionSignOutSchema = z.object({}).strict();

export type ControlPanelSignInInput = z.input<typeof ControlPanelSignInSchema>;

/** The direct Platform facade also accepts Better Auth's supported options. */
export const SessionSignInSchema = ControlPanelSignInSchema.extend({
  rememberMe: z.boolean().optional(),
  callbackURL: z.string().optional(),
});

export const agentScopes = [
  "projects:read",
  "projects:write",
  "workspace:read",
  "workspace:write",
  "workspace:exec",
  "deployments:write",
] as const;

export type AgentScope = (typeof agentScopes)[number];

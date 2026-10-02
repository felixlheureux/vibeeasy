import { z } from "zod";

/** Maximum encoded request body accepted by either sign-in ingress. */
export const MAX_SIGN_IN_REQUEST_BYTES = 8192;

/** Stable opaque account scope from a fresh Platform session check. */
export const ControlPanelIdentitySchema = z.object({
  authenticated: z.literal(true),
  accountScope: z.string().regex(/^[0-9a-f]{64}$/),
});

/** Existing email/password request accepted by the session facade. */
export const ControlPanelSignInSchema = z.object({
  email: z.email(),
  password: z.string().min(1, "Enter your password"),
});

/** Dashboard registration form; registration transport is not configured yet. */
export const ControlPanelSignUpSchema = ControlPanelSignInSchema.extend({
  password: z.string().min(8, "Must be at least 8 characters long."),
});

export type ControlPanelSignInInput = z.input<typeof ControlPanelSignInSchema>;

/** The direct Platform facade also accepts Better Auth's supported options. */
export const SessionSignInSchema = ControlPanelSignInSchema.extend({
  rememberMe: z.boolean().optional(),
  callbackURL: z.string().optional(),
});

// Fixed security policy shared by the three handoff boundaries, not an operator knob.
export const DASHBOARD_HANDOFF_TTL_SECONDS = 180;
export const DASHBOARD_HANDOFF_NONCE_BYTES = 32;
export const MAX_DASHBOARD_HANDOFF_BYTES = 4096;
export const DashboardHandoffNonceSchema = z
  .string()
  .length(DASHBOARD_HANDOFF_NONCE_BYTES * 2)
  .regex(/^[a-f0-9]+$/);
export const DashboardReturnPathSchema = z
  .string()
  .max(2048)
  .refine((value) => {
    if (
      !value.startsWith("/") ||
      value.startsWith("//") ||
      /[\\\\#\s]/.test(value)
    )
      return false;
    const url = new URL(value, "https://dashboard.invalid");
    // Current dashboard paths need no encoded characters. Queries remain Router-owned.
    return (
      url.origin === "https://dashboard.invalid" &&
      /^\/[A-Za-z0-9/_-]*$/.test(url.pathname) &&
      !url.pathname.startsWith("/api") &&
      `${url.pathname}${url.search}` === value
    );
  });
export const DashboardHandoffStartSchema = z
  .object({
    browserProof: DashboardHandoffNonceSchema,
    audience: z.url(),
    returnPath: DashboardReturnPathSchema,
  })
  .strict();
export const DashboardHandoffStartedSchema = z
  .object({
    intent: DashboardHandoffNonceSchema,
    url: z.url(),
  })
  .strict();
export const DashboardHandoffRedeemSchema = z
  .object({
    intent: DashboardHandoffNonceSchema,
    receipt: DashboardHandoffNonceSchema,
    browserProof: DashboardHandoffNonceSchema,
    audience: z.url(),
  })
  .strict();
export const DashboardHandoffResultSchema = z
  .object({
    returnPath: DashboardReturnPathSchema,
  })
  .strict();

export const agentScopes = [
  "projects:read",
  "projects:write",
  "workspace:read",
  "workspace:write",
  "workspace:exec",
  "deployments:write",
] as const;

export type AgentScope = (typeof agentScopes)[number];

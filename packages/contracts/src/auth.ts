import { z } from "zod";

/** The browser receives proof of a fresh Platform session check, not session data. */
export const ControlPanelIdentitySchema = z.object({
  authenticated: z.literal(true),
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

export const agentScopes = [
  "apps:read",
  "apps:write",
  "workspace:read",
  "workspace:write",
  "workspace:exec",
  "deployments:write",
] as const;

export type AgentScope = (typeof agentScopes)[number];

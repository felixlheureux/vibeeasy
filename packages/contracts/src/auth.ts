export const agentScopes = [
  "projects:read",
  "projects:write",
  "workspace:read",
  "workspace:write",
  "workspace:exec",
  "deployments:write",
] as const;

export type AgentScope = (typeof agentScopes)[number];

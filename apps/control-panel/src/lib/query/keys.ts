/** Identity is unscoped because it discovers the current verified account. */
export const queryKeys = {
  projectsLists: (scope: string) =>
    ["private", scope, "projects", "infinite"] as const,
  projectCreation: (scope: string) =>
    ["private", scope, "project-creation"] as const,
  projectsInfinite: (scope: string, query: string, archived: boolean) =>
    ["private", scope, "projects", "infinite", { query, archived }] as const,
  project: (scope: string, projectId: string) =>
    ["private", scope, "projects", "detail", projectId] as const,
  workspace: (scope: string, projectId: string) =>
    ["private", scope, "projects", "workspace", projectId] as const,
  production: (scope: string, projectId: string) =>
    ["private", scope, "projects", "production", projectId] as const,
  deploymentsInfinite: (scope: string, projectId: string) =>
    [
      "private",
      scope,
      "projects",
      "deployments",
      "infinite",
      projectId,
    ] as const,
  deployment: (scope: string, projectId: string, deploymentId: string) =>
    [
      "private",
      scope,
      "projects",
      "deployments",
      "detail",
      projectId,
      deploymentId,
    ] as const,
  account: (scope: string) => ["private", scope, "account"] as const,
  identity: () => ["identity"] as const,
  privateRoot: () => ["private"] as const,
  private: (accountScope: string) => ["private", accountScope] as const,
} as const;

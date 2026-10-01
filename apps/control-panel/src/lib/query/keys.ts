/** Identity is unscoped because it discovers the current verified account. */
export const queryKeys = {
  projectsInfinite: (scope: string, query: string, archived: boolean) =>
    ["private", scope, "projects", "infinite", { query, archived }] as const,
  project: (scope: string, projectId: string) =>
    ["private", scope, "projects", "detail", projectId] as const,
  workspace: (scope: string, projectId: string) =>
    ["private", scope, "projects", "workspace", projectId] as const,
  identity: () => ["identity"] as const,
  privateRoot: () => ["private"] as const,
  private: (accountScope: string) => ["private", accountScope] as const,
} as const;

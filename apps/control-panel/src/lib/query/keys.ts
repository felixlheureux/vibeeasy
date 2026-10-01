/** Identity is unscoped because it discovers the current verified account. */
export const queryKeys = {
  identity: () => ["identity"] as const,
  privateRoot: () => ["private"] as const,
  private: (accountScope: string) => ["private", accountScope] as const,
} as const;

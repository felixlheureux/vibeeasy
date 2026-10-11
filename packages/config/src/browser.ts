/** Browser-only policy. This entry point has no operator or Node imports. */
export const dashboardQueryPolicy = {
  identityStaleMs: 0,
  productStaleMs: 30_000,
  activeReleaseRefreshMs: 5_000,
  workingAppReadinessRefreshMs: 5_000,
  inactiveRetentionMs: 5 * 60_000,
  transientRetryCount: 1,
} as const;

export { sourceArchivePolicy } from "./source-archive-policy.ts";

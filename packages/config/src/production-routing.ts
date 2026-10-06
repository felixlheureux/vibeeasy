import type { EnvironmentConfig } from "./environments.js";

/** OpenTofu-owned private serving-plane bucket; shared by Platform and dispatch. */
export function productionRoutesBucketName(config: EnvironmentConfig): string {
  const suffix = {
    local: "local",
    development: "dev",
    production: "prd",
    test: "test",
  }[config.environment];
  return `production-routes-${suffix}`;
}

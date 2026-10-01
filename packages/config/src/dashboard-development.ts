import { getEnvironmentConfig } from "./environments.ts";

export type DashboardDevelopmentProfile = "local" | "cloud";

export const LOCAL_POSTGRES = {
  hostnames: ["localhost", "127.0.0.1", "[::1]"],
  port: 5432,
  database: "vibeeasy-postgres",
  connectionUrl:
    "postgres://postgres:postgres@127.0.0.1:5432/vibeeasy-postgres",
} as const;

/** Developer-facing origins and bindings. Deployment coordinates remain separate. */
export function dashboardDevelopmentProfile(
  profile: DashboardDevelopmentProfile,
) {
  const local = getEnvironmentConfig("local");
  const development = getEnvironmentConfig("development");
  if (profile === "local")
    return {
      profile,
      dashboardUrl: local.dashboardUrl,
      platformUrl: local.platformUrl,
      platformServiceName: local.platformServiceName,
      remote: false,
      host: new URL(local.dashboardUrl).hostname,
      port: Number(new URL(local.dashboardUrl).port),
    } as const;
  return {
    profile,
    // A separate loopback host prevents browser cookies from crossing modes.
    dashboardUrl: `http://localhost:${new URL(local.dashboardUrl).port}`,
    platformUrl: development.platformUrl,
    platformServiceName: development.platformServiceName,
    remote: true,
    host: "localhost",
    port: Number(new URL(local.dashboardUrl).port),
  } as const;
}

export function assertDashboardDevelopmentSelection(
  profile: string | undefined,
  env: NodeJS.ProcessEnv,
): DashboardDevelopmentProfile {
  if (profile !== "local" && profile !== "cloud")
    throw new Error("Select local or cloud dashboard development explicitly");
  if (env.VIBEEASY_ENVIRONMENT && env.VIBEEASY_ENVIRONMENT !== "local")
    throw new Error(
      "Unset VIBEEASY_ENVIRONMENT before local dashboard development",
    );
  if (
    profile === "local" &&
    (env.CLOUDFLARE_API_TOKEN || env.CLOUDFLARE_ACCOUNT_ID)
  )
    throw new Error(
      "Local dashboard development rejects inherited Cloudflare credentials",
    );
  if (profile === "cloud") {
    if (!env.CLOUDFLARE_API_TOKEN?.trim())
      throw new Error("Cloud-backed dashboard requires CLOUDFLARE_API_TOKEN");
    if (!/^[0-9a-f]{32}$/i.test(env.CLOUDFLARE_ACCOUNT_ID ?? ""))
      throw new Error(
        "Cloud-backed dashboard requires a 32-hex CLOUDFLARE_ACCOUNT_ID",
      );
  }
  return profile;
}

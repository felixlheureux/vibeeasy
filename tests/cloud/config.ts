import { getEnvironmentConfig } from "@vibeeasy/config";

import { CONTROL_PLANE_CONTRACT_VERSION } from "../../packages/contracts/src/index.js";

export interface SafeCloudAcceptanceTarget {
  readonly environment: string;
  readonly destructiveTestsAllowed: true;
  readonly contractVersion: number;
  readonly authUrl: string;
  readonly platformUrl: string;
}

export interface CloudTestConfig {
  readonly environment: string;
  readonly destructiveTestsAllowed: true;
  readonly contractVersion: number;
  readonly target: SafeCloudAcceptanceTarget;
  readonly authUrl: string;
  readonly platformUrl: string;
  readonly databaseUrl: string;
  readonly cloudflare: Readonly<{
    accountId: string;
    apiToken: string;
    containerApplicationId: string;
    platformServiceName: string;
    destructiveTestsAllowed: true;
  }>;
}

const requiredTestSecretKeys = [
  "VIBEEASY_CLOUD_TEST_CONTAINER_APPLICATION_ID",
  "VIBEEASY_CLOUD_TEST_DATABASE_URL",
  "VIBEEASY_CLOUD_TEST_CLOUDFLARE_API_TOKEN",
] as const;

let cached: CloudTestConfig | undefined;

/** Focused provider proof shares the existing cloud credential/config owner. */
export function d1ProviderTestConfig(source: NodeJS.ProcessEnv = process.env) {
  const environment = getEnvironmentConfig(
    source.VIBEEASY_ENVIRONMENT ?? "test",
  );
  const accountId = (
    source.VIBEEASY_CLOUD_TEST_CLOUDFLARE_ACCOUNT_ID ||
    source.CLOUDFLARE_ACCOUNT_ID ||
    ""
  ).trim();
  const apiToken =
    source.VIBEEASY_CLOUD_TEST_CLOUDFLARE_API_TOKEN?.trim() ?? "";
  if (
    !environment.destructiveTestsAllowed ||
    environment.environment === "local" ||
    !/^[0-9a-f]{32}$/.test(accountId) ||
    !apiToken
  )
    throw new Error(
      "PREFLIGHT: D1 provider tests require a non-production environment, test account and D1 Write test credential",
    );
  return Object.freeze({
    accountId,
    apiToken,
    destructiveTestsAllowed: true as const,
  });
}

function credentialFreeHttpsOrigin(
  value: string,
  varName: string,
  problems: string[],
): string {
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    ) {
      throw new Error();
    }
    return url.origin;
  } catch {
    problems.push(`${varName} must be a credential-free HTTPS origin`);
    return "https://invalid.example";
  }
}

export function cloudTestConfig(envNameOverride?: string): CloudTestConfig {
  if (cached && !envNameOverride) return cached;

  const envArg = process.argv
    .find((arg) => arg.startsWith("--env="))
    ?.slice("--env=".length);
  const targetEnv =
    envNameOverride || envArg || process.env.VIBEEASY_ENVIRONMENT || "test";

  // Canonical public coordinates come from the committed test environment config
  const envConfig = getEnvironmentConfig(targetEnv);

  if (!envConfig.destructiveTestsAllowed) {
    throw new Error(
      `CONFIGURATION: destructive cloud tests are NOT allowed in environment "${envConfig.environment}".`,
    );
  }

  const missing: string[] = requiredTestSecretKeys.filter(
    (key) => !process.env[key]?.trim(),
  );
  const problems: string[] = [];
  const value = (key: string) => process.env[key]?.trim() ?? "";

  // Cloud acceptance uses the selected environment's canonical public origins.
  const authUrl = credentialFreeHttpsOrigin(
    envConfig.authUrl,
    "authUrl",
    problems,
  );
  const platformUrl = credentialFreeHttpsOrigin(
    envConfig.platformUrl,
    "platformUrl",
    problems,
  );

  const prodConfig = getEnvironmentConfig("production");
  if (
    authUrl === prodConfig.authUrl ||
    platformUrl === prodConfig.platformUrl
  ) {
    problems.push(
      "cannot target production authUrl or platformUrl in cloud acceptance tests",
    );
  }

  const containerApplicationId = value(
    "VIBEEASY_CLOUD_TEST_CONTAINER_APPLICATION_ID",
  );
  if (
    containerApplicationId &&
    !/^(?:[0-9a-f]{32}|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/i.test(
      containerApplicationId,
    )
  ) {
    problems.push(
      "VIBEEASY_CLOUD_TEST_CONTAINER_APPLICATION_ID must be a Cloudflare Container application ID (UUID or native 32-hex namespace ID)",
    );
  }

  const databaseUrl = value("VIBEEASY_CLOUD_TEST_DATABASE_URL");
  if (databaseUrl) {
    try {
      const url = new URL(databaseUrl);
      if (!["postgres:", "postgresql:"].includes(url.protocol))
        throw new Error();
    } catch {
      problems.push(
        "VIBEEASY_CLOUD_TEST_DATABASE_URL must be a PostgreSQL URL",
      );
    }
  }

  const cloudflareAccountId =
    value("VIBEEASY_CLOUD_TEST_CLOUDFLARE_ACCOUNT_ID") ||
    value("CLOUDFLARE_ACCOUNT_ID");

  if (missing.length || problems.length) {
    const details = [
      ...(missing.length ? [`missing: ${missing.join(", ")}`] : []),
      ...problems,
    ];
    throw new Error(
      `CONFIGURATION: cloud acceptance configuration is incomplete (${details.join("; ")}). See docs/local-development.md#cloud-acceptance.`,
    );
  }

  const target: SafeCloudAcceptanceTarget = Object.freeze({
    environment: envConfig.environment,
    destructiveTestsAllowed: true,
    contractVersion: CONTROL_PLANE_CONTRACT_VERSION,
    authUrl,
    platformUrl,
  });

  cached = Object.freeze({
    environment: envConfig.environment,
    destructiveTestsAllowed: true,
    contractVersion: CONTROL_PLANE_CONTRACT_VERSION,
    target,
    authUrl,
    platformUrl,
    databaseUrl,
    cloudflare: Object.freeze({
      accountId: cloudflareAccountId,
      apiToken: value("VIBEEASY_CLOUD_TEST_CLOUDFLARE_API_TOKEN"),
      containerApplicationId,
      platformServiceName: envConfig.platformServiceName,
      destructiveTestsAllowed: true,
    }),
  });
  return cached;
}

import { existsSync, readFileSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";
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
  readonly github: Readonly<{
    appId: string;
    installationId: string;
    organization: string;
    privateKey: string;
    destructiveTestsAllowed: true;
  }>;
}

const requiredTestSecretKeys = [
  "VIBEEASY_CLOUD_TEST_CONTAINER_APPLICATION_ID",
  "VIBEEASY_CLOUD_TEST_DATABASE_URL",
  "VIBEEASY_CLOUD_TEST_CLOUDFLARE_API_TOKEN",
] as const;

let cached: CloudTestConfig | undefined;

/** Read-only host acceptance needs no Cloudflare/GitHub mutation credentials. */
export function oauthHostDatabaseUrl(
  env: NodeJS.ProcessEnv = process.env,
): string {
  const value = env.VIBEEASY_CLOUD_TEST_DATABASE_URL;
  try {
    if (
      !value ||
      !["postgres:", "postgresql:"].includes(new URL(value).protocol)
    )
      throw new Error();
    return value;
  } catch {
    throw new Error(
      "Provide VIBEEASY_CLOUD_TEST_DATABASE_URL for independent development account verification.",
    );
  }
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

function privateKeyFromFile(value: string, problems: string[]): string {
  const path = isAbsolute(value) ? value : resolve(value);
  if (!existsSync(path)) {
    problems.push(
      "VIBEEASY_CLOUD_TEST_GITHUB_APP_PRIVATE_KEY_FILE must name a readable file",
    );
    return "";
  }
  const key = readFileSync(path, "utf8");
  if (!key.includes("BEGIN PRIVATE KEY") || !key.includes("END PRIVATE KEY")) {
    problems.push(
      "VIBEEASY_CLOUD_TEST_GITHUB_APP_PRIVATE_KEY_FILE must contain a PKCS#8 PEM key",
    );
    return "";
  }
  return key;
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

  const rawPkcs8 = value("VIBEEASY_CLOUD_TEST_GITHUB_APP_PRIVATE_KEY_PKCS8");
  const privateKeyPath = value(
    "VIBEEASY_CLOUD_TEST_GITHUB_APP_PRIVATE_KEY_FILE",
  );
  if (!rawPkcs8 && !privateKeyPath) {
    missing.push("VIBEEASY_CLOUD_TEST_GITHUB_APP_PRIVATE_KEY_PKCS8 (or _FILE)");
  }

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
    !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(
      containerApplicationId,
    )
  ) {
    problems.push(
      "VIBEEASY_CLOUD_TEST_CONTAINER_APPLICATION_ID must be a Cloudflare Container application UUID",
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

  const githubAppId =
    value("VIBEEASY_CLOUD_TEST_GITHUB_APP_ID") || value("GITHUB_APP_ID");
  const githubInstallationId =
    value("VIBEEASY_CLOUD_TEST_GITHUB_INSTALLATION_ID") ||
    value("GITHUB_APP_INSTALLATION_ID");
  const githubOrganization =
    value("VIBEEASY_CLOUD_TEST_GITHUB_ORGANIZATION") ||
    envConfig.githubOrganization;
  const cloudflareAccountId =
    value("VIBEEASY_CLOUD_TEST_CLOUDFLARE_ACCOUNT_ID") ||
    value("CLOUDFLARE_ACCOUNT_ID");

  if (githubAppId && !/^\d+$/.test(githubAppId)) {
    problems.push("githubAppId must be numeric");
  }
  if (githubInstallationId && !/^\d+$/.test(githubInstallationId)) {
    problems.push("githubInstallationId must be numeric");
  }

  let privateKey = "";
  if (rawPkcs8) {
    if (
      !rawPkcs8.includes("BEGIN PRIVATE KEY") ||
      !rawPkcs8.includes("END PRIVATE KEY")
    ) {
      problems.push(
        "VIBEEASY_CLOUD_TEST_GITHUB_APP_PRIVATE_KEY_PKCS8 must contain a PKCS#8 PEM key",
      );
    } else {
      privateKey = rawPkcs8;
    }
  } else if (privateKeyPath) {
    privateKey = privateKeyFromFile(privateKeyPath, problems);
  }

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
    github: Object.freeze({
      appId: githubAppId,
      installationId: githubInstallationId,
      organization: githubOrganization,
      privateKey,
      destructiveTestsAllowed: true,
    }),
  });
  return cached;
}

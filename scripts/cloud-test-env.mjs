import { existsSync, readFileSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";

export function loadCloudTestEnv() {
  if (existsSync(".env.test")) process.loadEnvFile(".env.test");
}

export function githubPrivateKey() {
  const configured = process.env.VIBEEASY_CLOUD_TEST_GITHUB_APP_PRIVATE_KEY;
  if (!configured) return null;
  if (configured.includes("BEGIN PRIVATE KEY")) {
    return configured.replaceAll("\\n", "\n");
  }

  const path = isAbsolute(configured) ? configured : resolve(configured);
  if (existsSync(path)) return readFileSync(path, "utf8");

  try {
    const decoded = Buffer.from(configured, "base64").toString("utf8");
    return decoded.includes("BEGIN PRIVATE KEY") ? decoded : null;
  } catch {
    return null;
  }
}

export function validateCloudTestEnv() {
  loadCloudTestEnv();
  const required = [
    "VIBEEASY_CLOUD_TESTS",
    "VIBEEASY_CLOUD_TEST_PLATFORM_URL",
    "VIBEEASY_CLOUD_TEST_CONTAINER_APPLICATION_ID",
    "VIBEEASY_CLOUD_TEST_DATABASE_URL",
    "VIBEEASY_CLOUD_TEST_CLOUDFLARE_ACCOUNT_ID",
    "VIBEEASY_CLOUD_TEST_CLOUDFLARE_API_TOKEN",
    "VIBEEASY_CLOUD_TEST_GITHUB_APP_ID",
    "VIBEEASY_CLOUD_TEST_GITHUB_INSTALLATION_ID",
    "VIBEEASY_CLOUD_TEST_GITHUB_ORGANIZATION",
    "VIBEEASY_CLOUD_TEST_GITHUB_APP_PRIVATE_KEY",
  ];
  const missing = required.filter((name) => !process.env[name]?.trim());
  const problems = [];

  if (!/^(?:1|true)$/i.test(process.env.VIBEEASY_CLOUD_TESTS ?? "")) {
    problems.push("VIBEEASY_CLOUD_TESTS must be true");
  }
  try {
    const url = new URL(process.env.VIBEEASY_CLOUD_TEST_PLATFORM_URL ?? "");
    if (url.protocol !== "https:" || url.username || url.password) {
      problems.push(
        "VIBEEASY_CLOUD_TEST_PLATFORM_URL must be a credential-free HTTPS origin",
      );
    }
  } catch {
    problems.push("VIBEEASY_CLOUD_TEST_PLATFORM_URL must be a valid URL");
  }
  if (
    process.env.VIBEEASY_CLOUD_TEST_CONTAINER_APPLICATION_ID &&
    !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(
      process.env.VIBEEASY_CLOUD_TEST_CONTAINER_APPLICATION_ID,
    )
  ) {
    problems.push(
      "VIBEEASY_CLOUD_TEST_CONTAINER_APPLICATION_ID must be a Cloudflare Container application UUID",
    );
  }
  if (process.env.VIBEEASY_CLOUD_TEST_GITHUB_APP_PRIVATE_KEY && !githubPrivateKey()) {
    problems.push(
      "VIBEEASY_CLOUD_TEST_GITHUB_APP_PRIVATE_KEY must contain a PKCS#8 PEM, base64 PEM, or readable PEM path",
    );
  }

  if (missing.length || problems.length) {
    const details = [
      ...(missing.length ? [`missing: ${missing.join(", ")}`] : []),
      ...problems,
    ];
    throw new Error(
      `Cloud acceptance configuration is incomplete (${details.join("; ")}). See docs/local-development.md#cloud-acceptance.`,
    );
  }
}

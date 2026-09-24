import { existsSync } from "node:fs";
import { chromium } from "@playwright/test";
import { checkSandboxVersionParity } from "../../scripts/check-sandbox-version.mjs";
import { type CloudTestConfig, cloudTestConfig } from "./config.js";

export interface ReadyResponse {
  status: string;
  service: string;
  environment: string;
  release: string;
  contract_version: number;
}

export async function verifyReadyEndpoint(
  url: string,
  expectedService: string,
  expectedContractVersion: number,
  fetchFn: typeof fetch = fetch,
): Promise<ReadyResponse> {
  let response: Response;
  try {
    response = await fetchFn(`${url}/ready`, {
      signal: AbortSignal.timeout(10_000),
    });
  } catch (err) {
    throw new Error(
      `PREFLIGHT: Failed to reach ${expectedService} at ${url}/ready: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  if (!response.ok) {
    throw new Error(
      `PREFLIGHT: ${expectedService} /ready returned HTTP status ${response.status}`,
    );
  }

  const data = (await response.json()) as Partial<ReadyResponse>;
  if (data.status !== "ready") {
    throw new Error(
      `PREFLIGHT: ${expectedService} reported status "${data.status}" (expected "ready")`,
    );
  }
  if (data.service !== expectedService) {
    throw new Error(
      `PREFLIGHT: Expected service "${expectedService}", received "${data.service}"`,
    );
  }
  if (data.contract_version !== expectedContractVersion) {
    throw new Error(
      `PREFLIGHT: ${expectedService} contract version mismatch (expected ${expectedContractVersion}, got ${data.contract_version})`,
    );
  }
  return data as ReadyResponse;
}

export async function checkPreflight(
  config: CloudTestConfig,
  fetchFn: typeof fetch = fetch,
): Promise<{ auth: ReadyResponse; platform: ReadyResponse }> {
  const [authReady, platformReady] = await Promise.all([
    verifyReadyEndpoint(
      config.authUrl,
      "auth",
      config.contractVersion,
      fetchFn,
    ),
    verifyReadyEndpoint(
      config.platformUrl,
      "platform",
      config.contractVersion,
      fetchFn,
    ),
  ]);

  if (authReady.environment !== platformReady.environment) {
    throw new Error(
      `PREFLIGHT: Environment mismatch between auth (${authReady.environment}) and platform (${platformReady.environment})`,
    );
  }

  if (!existsSync(chromium.executablePath())) {
    throw new Error(
      "CONFIGURATION: Playwright Chromium is not installed. Run `corepack pnpm exec playwright install chromium`.",
    );
  }

  const sandboxParity = checkSandboxVersionParity();
  if (!sandboxParity.ok) {
    throw new Error(
      `PREFLIGHT: Sandbox version parity check failed:\n${sandboxParity.errors.map((e: string) => `  - ${e}`).join("\n")}`,
    );
  }

  return { auth: authReady, platform: platformReady };
}

if (
  process.argv[1] &&
  (process.argv[1].endsWith("preflight.ts") ||
    process.argv[1].endsWith("preflight.js"))
) {
  try {
    const config = cloudTestConfig();
    const result = await checkPreflight(config);
    process.stdout.write(
      `Cloud acceptance preflight passed: auth release=${result.auth.release}, platform release=${result.platform.release}, contract_version=${result.auth.contract_version}.\n`,
    );
  } catch (error) {
    process.stderr.write(
      `${error instanceof Error ? error.message : String(error)}\n`,
    );
    process.exitCode = 1;
  }
}

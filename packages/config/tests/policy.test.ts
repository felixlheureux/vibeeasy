import {
  CONFIG_BY_KEY,
  DEFAULT_QUOTA_POLICY,
  DEFAULT_RUNTIME_CONFIG,
  POLICY_ENV_KEYS,
  parsePositiveInteger,
  resolvePolicyFromEnv,
  resolveQuotaPolicy,
  resolveRuntimeConfig,
} from "@vibeeasy/config";
import { describe, expect, it } from "vitest";

describe("typed policy ownership", () => {
  it("validates retirement-only timing independently of operation/test budgets", () => {
    expect(DEFAULT_RUNTIME_CONFIG.maintenance).toEqual({
      idleRetirementDelayMs: 90_000,
      alarmRetryDelayMs: 30_000,
      failureBackoffMaxMs: 300_000,
      transientFailureLimit: 5,
    });
    for (const idleRetirementDelayMs of [
      0,
      -1,
      1.5,
      Number.MAX_SAFE_INTEGER + 1,
    ]) {
      expect(() =>
        resolveRuntimeConfig({ maintenance: { idleRetirementDelayMs } }),
      ).toThrow();
    }
    expect(() =>
      resolveRuntimeConfig({ maintenance: { alarmRetryDelayMs: -1 } }),
    ).toThrow();
    for (const maintenance of [
      { transientFailureLimit: 0 },
      { transientFailureLimit: 101 },
      { failureBackoffMaxMs: 0 },
      { failureBackoffMaxMs: 1 },
    ])
      expect(() => resolveRuntimeConfig({ maintenance })).toThrow();
    expect(
      resolveRuntimeConfig({
        maintenance: { idleRetirementDelayMs: 1000, alarmRetryDelayMs: 500 },
      }).operations,
    ).toEqual(DEFAULT_RUNTIME_CONFIG.operations);
  });
  it("keeps original resource and runtime defaults under separate owners", () => {
    expect(DEFAULT_QUOTA_POLICY.projects.maxProjectsPerWorkspace).toBe(5);
    expect(DEFAULT_QUOTA_POLICY.workspace).toEqual({
      maxSourceArchiveBytes: 16_777_216,
      maxExpandedSourceArchiveBytes: 33_554_432,
      maxSourceArchiveEntryBytes: 8_388_608,
      maxSourceArchiveEntries: 4096,
      maxSourceArchivePathBytes: 4096,
      maxOutputBytes: 1_048_576,
      maxOutputLines: 2_000,
    });
    expect(DEFAULT_QUOTA_POLICY.snapshots.maxSnapshotBytes).toBe(10_485_760);
    expect(DEFAULT_RUNTIME_CONFIG.deployments.deploymentTimeoutMs).toBe(
      630_000,
    );
    expect(DEFAULT_RUNTIME_CONFIG.workspace).toEqual({
      commandTimeoutMs: 120_000,
      commandStartWaitMs: 1_000,
      commandInspectionWaitMs: 10_000,
      devServerReadyTimeoutMs: 120_000,
      semanticReadyTimeoutMs: 90_000,
      pnpmInstallTimeoutMs: 120_000,
      gitOperationTimeoutMs: 60_000,
      gitCloneTimeoutMs: 55_000,
    });
    expect(DEFAULT_RUNTIME_CONFIG.coordinator).toEqual({
      leaseDurationMs: 900_000,
      heartbeatExtensionMs: 900_000,
      waiterDurationMs: 30_000,
      admissionWaitMs: 60_000,
      retryAfterMs: 500,
      clientHeartbeatIntervalMs: 30_000,
    });
    expect(DEFAULT_RUNTIME_CONFIG.snapshots).toEqual({
      snapshotExportTimeoutMs: 90_000,
      snapshotImportTimeoutMs: 90_000,
      snapshotTransferTimeoutMs: 60_000,
    });
    expect(DEFAULT_RUNTIME_CONFIG.operations).toEqual({
      defaultOperationTimeoutMs: 210_000,
      checkpointTimeoutMs: 330_000,
      minOperationHeadroomMs: 1_000,
    });
    expect(Object.isFrozen(DEFAULT_QUOTA_POLICY)).toBe(true);
    expect(Object.isFrozen(DEFAULT_RUNTIME_CONFIG)).toBe(true);
  });

  it("rejects invalid integers and cross-field relationships", () => {
    for (const value of [
      0,
      -1,
      1.5,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.MAX_SAFE_INTEGER + 1,
      "5junk",
      "-1",
      "1.5",
      null,
    ]) {
      expect(() => parsePositiveInteger(value, "limit")).toThrow();
    }
    expect(parsePositiveInteger(" 42 ", "limit")).toBe(42);
    expect(() =>
      resolveQuotaPolicy({
        deployments: { maxConcurrentDeployments: 101 },
      }),
    ).toThrow();
    expect(() =>
      resolveRuntimeConfig({ operations: { minOperationHeadroomMs: 210_000 } }),
    ).toThrow(/strictly less/);
    expect(() =>
      resolveRuntimeConfig({ workspace: { commandTimeoutMs: 210_001 } }),
    ).toThrow(/cannot exceed/);
    expect(() =>
      resolveRuntimeConfig({ workspace: { commandStartWaitMs: -1 } }),
    ).toThrow();
    expect(() =>
      resolveRuntimeConfig({ workspace: { commandStartWaitMs: 11_000 } }),
    ).toThrow(/fit inside/);
    expect(() =>
      resolveRuntimeConfig({ workspace: { commandInspectionWaitMs: 30_001 } }),
    ).toThrow();
    expect(() =>
      resolveQuotaPolicy({ observation: { maxWaitingCommandInspections: 0 } }),
    ).toThrow();
    expect(
      resolveQuotaPolicy({ observation: { maxWaitingCommandInspections: 1 } })
        .observation.maxWaitingCommandInspections,
    ).toBe(1);
    expect(() =>
      resolveRuntimeConfig({
        coordinator: { clientHeartbeatIntervalMs: 900_000 },
      }),
    ).toThrow(/at most half/);
    expect(() =>
      resolveRuntimeConfig({ coordinator: { heartbeatExtensionMs: 30_000 } }),
    ).toThrow(/at most half/);
    expect(() =>
      resolveRuntimeConfig({ coordinator: { retryAfterMs: 1_800_000 } }),
    ).toThrow(/strictly less/);
    expect(() =>
      resolveRuntimeConfig({ snapshots: { snapshotExportTimeoutMs: 210_001 } }),
    ).toThrow(/cannot exceed/);
  });

  it("parses supported deploy-time overrides through the canonical inventory", () => {
    expect(Object.keys(POLICY_ENV_KEYS).sort()).toEqual(
      [...CONFIG_BY_KEY.keys()]
        .filter((key) => key.startsWith("VIBEEASY_QUOTA_"))
        .sort(),
    );
    const config = resolvePolicyFromEnv({
      VIBEEASY_QUOTA_MAX_PROJECTS_PER_WORKSPACE: "8",
      VIBEEASY_QUOTA_WORKSPACE_COMMAND_TIMEOUT_MS: "30000",
      VIBEEASY_QUOTA_WORKSPACE_MAX_OUTPUT_BYTES: "2048",
    });
    expect(config.quota.projects.maxProjectsPerWorkspace).toBe(8);
    expect(config.quota.workspace.maxOutputBytes).toBe(2048);
    expect(config.runtime.workspace.commandTimeoutMs).toBe(30_000);
    expect(config.runtime.workspace.devServerReadyTimeoutMs).toBe(120_000);
    expect(() =>
      resolvePolicyFromEnv({ VIBEEASY_QUOTA_MAX_PROJECTS_PER_WORKSPACE: "0" }),
    ).toThrow();
    expect(() =>
      resolvePolicyFromEnv({ BETA_QUOTA_MAX_PROJECTS_PER_WORKSPACE: "8" }),
    ).toThrow(/Obsolete/);
    expect(() =>
      resolvePolicyFromEnv({
        VIBEEASY_QUOTA_MAX_ACTIVE_BROWSER_SESSIONS_PER_PROJECT: "2",
      }),
    ).toThrow(/Browser Run controls are retired/);
  });
});

it("requires an admission budget larger than one polling interval", () => {
  expect(() =>
    resolveRuntimeConfig({
      coordinator: {
        admissionWaitMs: DEFAULT_RUNTIME_CONFIG.coordinator.retryAfterMs,
      },
    }),
  ).toThrow();
});

it("rejects retired deployment controls and invalid admission retry budgets", () => {
  for (const key of [
    "VIBEEASY_QUOTA_MAX_ACTIVE_DEPLOYMENTS_PER_PROJECT",
    "VIBEEASY_QUOTA_MAX_QUEUED_DEPLOYMENTS_PER_PROJECT",
    "VIBEEASY_QUOTA_MAX_QUEUED_DEPLOYMENTS_PER_USER",
  ])
    expect(() => resolvePolicyFromEnv({ [key]: "2" })).toThrow(/Obsolete/);
  expect(
    resolvePolicyFromEnv({ VIBEEASY_QUOTA_MAX_CONCURRENT_DEPLOYMENTS: "3" })
      .quota.deployments.maxConcurrentDeployments,
  ).toBe(3);
  expect(() =>
    resolveRuntimeConfig({ deployments: { admissionRetryLimit: 10_001 } }),
  ).toThrow();
  expect(() =>
    resolveRuntimeConfig({ deployments: { admissionRetryDelayMs: 0 } }),
  ).toThrow();
});

it.each([
  "VIBEEASY_QUOTA_MAX_ACTIVE_BROWSER_SESSIONS_PER_USER",
  "VIBEEASY_QUOTA_BROWSER_SESSION_IDLE_TIMEOUT_MS",
  "VIBEEASY_QUOTA_BROWSER_MAX_SESSION_DURATION_MS",
])("rejects retired browser override %s", (key) => {
  expect(() => resolvePolicyFromEnv({ [key]: "1" })).toThrow(/Obsolete/);
  expect(CONFIG_BY_KEY.has(key)).toBe(false);
});

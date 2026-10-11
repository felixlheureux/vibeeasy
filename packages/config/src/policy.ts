import * as z from "zod";
import { sourceArchivePolicy } from "./source-archive-policy.ts";

const positive = z.number().int().safe().positive();

export const QuotaPolicySchema = z.object({
  projects: z.object({ maxProjectsPerWorkspace: positive }),
  browser: z.object({
    maxActiveSessionsPerUser: positive,
  }),
  deployments: z.object({
    maxConcurrentDeployments: positive.max(100),
    maxBuildArtifactBytes: positive,
    maxBuildFileBytes: positive,
    maxBuildFiles: positive,
  }),
  workspace: z.object({
    maxSourceArchiveBytes: positive,
    maxExpandedSourceArchiveBytes: positive,
    maxSourceArchiveEntryBytes: positive,
    maxSourceArchiveEntries: positive,
    maxSourceArchivePathBytes: positive,
    maxOutputBytes: positive,
    maxOutputLines: positive,
    maxPreviewConnections: positive,
    maxPreviewFrameBytes: positive,
  }),
  observation: z.object({
    maxBrowserScreenshotBytes: positive,
    maxBrowserConsoleEvents: positive,
    maxBrowserNetworkEvents: positive,
    maxBrowserDomBytes: positive.min(2),
    maxBrowserRetainedEvents: positive,
    maxBrowserScannedElements: positive,
    maxCodeOutlineDepth: positive,
    maxCodeOutlineItems: positive,
    maxCodeOutlineTextBytes: positive,
    maxCodeReferences: positive,
    maxCodeDiagnostics: positive,
    maxCodeDiagnosticTextBytes: positive,
  }),
  snapshots: z.object({ maxSnapshotBytes: positive }),
});
export type QuotaPolicy = z.infer<typeof QuotaPolicySchema>;
export type ProjectQuota = QuotaPolicy["projects"];
export type QuotaPolicyOverrides = {
  [K in keyof QuotaPolicy]?: Partial<QuotaPolicy[K]>;
};

export const RuntimeConfigSchema = z
  .object({
    browser: z.object({
      // Browser Run binding keepAlive accepts 10 seconds–20 minutes.
      sessionIdleTimeoutMs: positive.min(10_000).max(1_200_000),
      maxSessionDurationMs: positive,
      pageLoadTimeoutMs: positive,
      actionTimeoutMs: positive,
      screenshotTimeoutMs: positive,
      observerAttachmentTimeoutMs: positive,
    }),
    deployments: z.object({
      deploymentTimeoutMs: positive,
      healthTimeoutMs: positive,
      healthRequestTimeoutMs: positive,
      healthRetryDelayMs: positive,
      admissionRetryDelayMs: positive,
      admissionRetryLimit: positive.max(10_000),
    }),
    maintenance: z.object({
      idleRetirementDelayMs: positive,
      alarmRetryDelayMs: positive,
    }),
    workspace: z.object({
      commandTimeoutMs: positive,
      devServerReadyTimeoutMs: positive,
      semanticReadyTimeoutMs: positive,
      pnpmInstallTimeoutMs: positive,
      gitOperationTimeoutMs: positive,
      gitCloneTimeoutMs: positive,
    }),
    coordinator: z.object({
      leaseDurationMs: positive,
      heartbeatExtensionMs: positive,
      waiterDurationMs: positive,
      admissionWaitMs: positive,
      retryAfterMs: positive,
      clientHeartbeatIntervalMs: positive,
    }),
    preview: z.object({ tokenTtlMs: positive.multipleOf(1_000) }),
    snapshots: z.object({
      snapshotExportTimeoutMs: positive,
      snapshotImportTimeoutMs: positive,
      snapshotTransferTimeoutMs: positive,
    }),
    operations: z.object({
      defaultOperationTimeoutMs: positive,
      checkpointTimeoutMs: positive,
      minOperationHeadroomMs: positive,
    }),
  })
  .superRefine((config, ctx) => {
    if (
      config.deployments.healthTimeoutMs >
        config.deployments.deploymentTimeoutMs ||
      config.deployments.healthRequestTimeoutMs >
        config.deployments.healthTimeoutMs ||
      config.deployments.healthRetryDelayMs >=
        config.deployments.healthTimeoutMs
    )
      ctx.addIssue({
        code: "custom",
        path: ["deployments", "healthTimeoutMs"],
        message:
          "Health request/retry budgets must fit the health and deployment deadlines",
      });
    if (
      config.browser.sessionIdleTimeoutMs > config.browser.maxSessionDurationMs
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["browser", "sessionIdleTimeoutMs"],
        message: `sessionIdleTimeoutMs (${config.browser.sessionIdleTimeoutMs}) cannot exceed maxSessionDurationMs (${config.browser.maxSessionDurationMs})`,
      });
    }
    if (
      config.operations.minOperationHeadroomMs >=
      config.operations.defaultOperationTimeoutMs
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["operations", "minOperationHeadroomMs"],
        message: `minOperationHeadroomMs (${config.operations.minOperationHeadroomMs}) must be strictly less than defaultOperationTimeoutMs (${config.operations.defaultOperationTimeoutMs})`,
      });
    }
    if (
      config.operations.minOperationHeadroomMs >=
      config.operations.checkpointTimeoutMs
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["operations", "checkpointTimeoutMs"],
        message: "checkpointTimeoutMs must exceed minOperationHeadroomMs",
      });
    }
    if (
      config.coordinator.clientHeartbeatIntervalMs * 2 >
        config.coordinator.leaseDurationMs ||
      config.coordinator.clientHeartbeatIntervalMs * 2 >
        config.coordinator.heartbeatExtensionMs
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["coordinator", "clientHeartbeatIntervalMs"],
        message:
          "clientHeartbeatIntervalMs must be at most half of leaseDurationMs and heartbeatExtensionMs",
      });
    }
    if (config.coordinator.admissionWaitMs <= config.coordinator.retryAfterMs) {
      ctx.addIssue({
        code: "custom",
        path: ["coordinator", "admissionWaitMs"],
        message: "admissionWaitMs must exceed retryAfterMs",
      });
    }
    if (
      config.coordinator.retryAfterMs >= config.coordinator.waiterDurationMs
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["coordinator", "retryAfterMs"],
        message: "retryAfterMs must be strictly less than waiterDurationMs",
      });
    }
    for (const [name, value] of Object.entries(config.workspace)) {
      if (
        value > config.operations.defaultOperationTimeoutMs &&
        name !== "gitOperationTimeoutMs" &&
        name !== "gitCloneTimeoutMs"
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["workspace", name],
          message: `${name} (${value}) cannot exceed defaultOperationTimeoutMs (${config.operations.defaultOperationTimeoutMs})`,
        });
      }
    }
    for (const [name, value] of Object.entries(config.snapshots)) {
      if (value > config.operations.defaultOperationTimeoutMs) {
        ctx.addIssue({
          code: "custom",
          path: ["snapshots", name],
          message: `${name} (${value}) cannot exceed defaultOperationTimeoutMs (${config.operations.defaultOperationTimeoutMs})`,
        });
      }
    }
  });
export type RuntimeConfig = z.infer<typeof RuntimeConfigSchema>;
export type RuntimeConfigOverrides = {
  [K in keyof RuntimeConfig]?: Partial<RuntimeConfig[K]>;
};

export const DEFAULT_QUOTA_POLICY: QuotaPolicy = Object.freeze({
  projects: Object.freeze({ maxProjectsPerWorkspace: 5 }),
  browser: Object.freeze({
    maxActiveSessionsPerUser: 2,
  }),
  deployments: Object.freeze({
    maxConcurrentDeployments: 1,
    maxBuildArtifactBytes: 8 * 1024 * 1024,
    maxBuildFileBytes: 4 * 1024 * 1024,
    maxBuildFiles: 1024,
  }),
  workspace: Object.freeze({
    ...sourceArchivePolicy,
    maxOutputBytes: 1024 * 1024,
    maxOutputLines: 2_000,
    maxPreviewConnections: 32,
    maxPreviewFrameBytes: 1024 * 1024,
  }),
  observation: Object.freeze({
    maxBrowserScreenshotBytes: 2 * 1024 * 1024,
    maxBrowserConsoleEvents: 100,
    maxBrowserNetworkEvents: 100,
    maxBrowserDomBytes: 1024 * 1024,
    maxBrowserRetainedEvents: 64,
    maxBrowserScannedElements: 300,
    maxCodeOutlineDepth: 5,
    maxCodeOutlineItems: 500,
    maxCodeOutlineTextBytes: 64 * 1024,
    maxCodeReferences: 100,
    maxCodeDiagnostics: 100,
    maxCodeDiagnosticTextBytes: 64 * 1024,
  }),
  snapshots: Object.freeze({ maxSnapshotBytes: 10 * 1024 * 1024 }),
});
export const DEFAULT_RUNTIME_CONFIG: RuntimeConfig = Object.freeze({
  browser: Object.freeze({
    sessionIdleTimeoutMs: 60_000,
    maxSessionDurationMs: 600_000,
    pageLoadTimeoutMs: 50_000,
    actionTimeoutMs: 40_000,
    screenshotTimeoutMs: 40_000,
    observerAttachmentTimeoutMs: 630_000,
  }),
  deployments: Object.freeze({
    deploymentTimeoutMs: 630_000,
    healthTimeoutMs: 60_000,
    healthRequestTimeoutMs: 35_000,
    healthRetryDelayMs: 1_000,
    admissionRetryDelayMs: 30_000,
    admissionRetryLimit: 10_000,
  }),
  maintenance: Object.freeze({
    // Automatic durability occurs only before eligible idle retirement.
    idleRetirementDelayMs: 90_000,
    alarmRetryDelayMs: 30_000,
  }),
  workspace: Object.freeze({
    commandTimeoutMs: 120_000,
    // Human-authorized additional 30s of runtime headroom after measured
    // cold App startup. Cleanup remains reserved within each owning deadline.
    devServerReadyTimeoutMs: 120_000,
    // Measured cold starter project load approaches 30s on native standard-1.
    semanticReadyTimeoutMs: 90_000,
    pnpmInstallTimeoutMs: 120_000,
    gitOperationTimeoutMs: 60_000,
    gitCloneTimeoutMs: 55_000,
  }),
  coordinator: Object.freeze({
    leaseDurationMs: 900_000,
    heartbeatExtensionMs: 900_000,
    waiterDurationMs: 30_000,
    admissionWaitMs: 60_000,
    retryAfterMs: 500,
    clientHeartbeatIntervalMs: 30_000,
  }),
  preview: Object.freeze({ tokenTtlMs: 86_400_000 }),
  snapshots: Object.freeze({
    snapshotExportTimeoutMs: 90_000,
    snapshotImportTimeoutMs: 90_000,
    snapshotTransferTimeoutMs: 60_000,
  }),
  operations: Object.freeze({
    defaultOperationTimeoutMs: 210_000,
    checkpointTimeoutMs: 330_000,
    minOperationHeadroomMs: 1_000,
  }),
});

export function parsePositiveInteger(
  value: unknown,
  fieldName: string,
): number {
  if (value === undefined || value === null || value === "")
    throw new Error(`Missing value for required integer field "${fieldName}"`);
  let num: number;
  if (typeof value === "number") num = value;
  else if (typeof value === "string") {
    const trimmed = value.trim();
    if (!/^\d+$/.test(trimmed))
      throw new Error(
        `Invalid integer value for "${fieldName}": "${value}". Expected a positive decimal integer.`,
      );
    num = Number(trimmed);
  } else
    throw new Error(
      `Invalid type for "${fieldName}": expected number or string, received ${typeof value}`,
    );
  if (!Number.isSafeInteger(num) || num <= 0)
    throw new Error(
      `Invalid integer value for "${fieldName}": ${num}. Must be a safe positive integer (> 0).`,
    );
  return num;
}

function merge<T extends Record<string, Record<string, number>>>(
  defaults: T,
  overrides?: { [K in keyof T]?: Partial<T[K]> },
): T {
  if (!overrides) return defaults;
  const result = {} as T;
  for (const key of Object.keys(defaults) as (keyof T)[]) {
    result[key] = Object.freeze({
      ...defaults[key],
      ...overrides[key],
    }) as T[typeof key];
  }
  return Object.freeze(result);
}
export function validateQuotaPolicy(value: QuotaPolicy): void {
  QuotaPolicySchema.parse(value);
}
export function validateRuntimeConfig(value: RuntimeConfig): void {
  RuntimeConfigSchema.parse(value);
}
export function resolveQuotaPolicy(
  overrides?: QuotaPolicyOverrides,
): QuotaPolicy {
  const resolved = merge(DEFAULT_QUOTA_POLICY, overrides);
  validateQuotaPolicy(resolved);
  return resolved;
}
export function resolveRuntimeConfig(
  overrides?: RuntimeConfigOverrides,
): RuntimeConfig {
  const resolved = merge(DEFAULT_RUNTIME_CONFIG, overrides);
  validateRuntimeConfig(resolved);
  return resolved;
}

export const POLICY_ENV_KEYS = {
  VIBEEASY_QUOTA_MAX_PROJECTS_PER_WORKSPACE: [
    "quota",
    "projects",
    "maxProjectsPerWorkspace",
  ],
  VIBEEASY_QUOTA_MAX_ACTIVE_BROWSER_SESSIONS_PER_USER: [
    "quota",
    "browser",
    "maxActiveSessionsPerUser",
  ],
  VIBEEASY_QUOTA_BROWSER_SESSION_IDLE_TIMEOUT_MS: [
    "runtime",
    "browser",
    "sessionIdleTimeoutMs",
  ],
  VIBEEASY_QUOTA_BROWSER_MAX_SESSION_DURATION_MS: [
    "runtime",
    "browser",
    "maxSessionDurationMs",
  ],
  VIBEEASY_QUOTA_MAX_CONCURRENT_DEPLOYMENTS: [
    "quota",
    "deployments",
    "maxConcurrentDeployments",
  ],
  VIBEEASY_QUOTA_WORKSPACE_COMMAND_TIMEOUT_MS: [
    "runtime",
    "workspace",
    "commandTimeoutMs",
  ],
  VIBEEASY_QUOTA_WORKSPACE_MAX_OUTPUT_BYTES: [
    "quota",
    "workspace",
    "maxOutputBytes",
  ],
  VIBEEASY_QUOTA_WORKSPACE_MAX_OUTPUT_LINES: [
    "quota",
    "workspace",
    "maxOutputLines",
  ],
  VIBEEASY_QUOTA_DEV_SERVER_READY_TIMEOUT_MS: [
    "runtime",
    "workspace",
    "devServerReadyTimeoutMs",
  ],
  VIBEEASY_QUOTA_PNPM_INSTALL_TIMEOUT_MS: [
    "runtime",
    "workspace",
    "pnpmInstallTimeoutMs",
  ],
  VIBEEASY_QUOTA_GIT_OPERATION_TIMEOUT_MS: [
    "runtime",
    "workspace",
    "gitOperationTimeoutMs",
  ],
  VIBEEASY_QUOTA_MAX_SNAPSHOT_BYTES: ["quota", "snapshots", "maxSnapshotBytes"],
  VIBEEASY_QUOTA_DEFAULT_OPERATION_TIMEOUT_MS: [
    "runtime",
    "operations",
    "defaultOperationTimeoutMs",
  ],
  VIBEEASY_QUOTA_MIN_OPERATION_HEADROOM_MS: [
    "runtime",
    "operations",
    "minOperationHeadroomMs",
  ],
} as const;

export function resolvePolicyFromEnv(
  rawEnv: Record<string, unknown> = {},
  quotaOverrides: QuotaPolicyOverrides = {},
  runtimeOverrides: RuntimeConfigOverrides = {},
): { quota: QuotaPolicy; runtime: RuntimeConfig } {
  for (const key of Object.keys(rawEnv)) {
    if (
      key.startsWith("BETA_QUOTA_") ||
      [
        "VIBEEASY_QUOTA_MAX_ACTIVE_DEPLOYMENTS_PER_PROJECT",
        "VIBEEASY_QUOTA_MAX_QUEUED_DEPLOYMENTS_PER_PROJECT",
        "VIBEEASY_QUOTA_MAX_QUEUED_DEPLOYMENTS_PER_USER",
      ].includes(key) ||
      key === "VIBEEASY_QUOTA_MAX_ACTIVE_BROWSER_SESSIONS_PER_PROJECT"
    )
      throw new Error(
        `Obsolete configuration variable ${key}; per-Project admission is fixed; one browser session per Project is fixed`,
      );
  }
  const quota = structuredClone(quotaOverrides) as Record<
    string,
    Record<string, number>
  >;
  const runtime = structuredClone(runtimeOverrides) as Record<
    string,
    Record<string, number>
  >;
  for (const [key, [owner, group, field]] of Object.entries(POLICY_ENV_KEYS)) {
    if (rawEnv[key] === undefined) continue;
    const target = owner === "quota" ? quota : runtime;
    if (!target[group]) target[group] = {};
    target[group][field] = parsePositiveInteger(rawEnv[key], key);
  }
  return {
    quota: resolveQuotaPolicy(quota),
    runtime: resolveRuntimeConfig(runtime),
  };
}

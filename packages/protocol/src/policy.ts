import * as z from "zod";

export const BetaProjectsPolicySchema = z.object({
  maxProjectsPerWorkspace: z.number().int().positive(),
});
export type BetaProjectsPolicy = z.infer<typeof BetaProjectsPolicySchema>;

export const BetaBrowserPolicySchema = z.object({
  maxActiveSessionsPerProject: z.number().int().positive(),
  maxActiveSessionsPerUser: z.number().int().positive(),
  sessionIdleTimeoutMs: z.number().int().positive(),
  maxSessionDurationMs: z.number().int().positive(),
});
export type BetaBrowserPolicy = z.infer<typeof BetaBrowserPolicySchema>;

export const BetaDeploymentsPolicySchema = z.object({
  maxActiveDeploymentsPerProject: z.number().int().positive(),
  maxQueuedDeploymentsPerProject: z.number().int().positive(),
  maxQueuedDeploymentsPerUser: z.number().int().positive(),
  deploymentTimeoutMs: z.number().int().positive(),
});
export type BetaDeploymentsPolicy = z.infer<typeof BetaDeploymentsPolicySchema>;

export const BetaWorkspacePolicySchema = z.object({
  commandTimeoutMs: z.number().int().positive(),
  maxOutputBytes: z.number().int().positive(),
  maxOutputLines: z.number().int().positive(),
  devServerReadyTimeoutMs: z.number().int().positive(),
  pnpmInstallTimeoutMs: z.number().int().positive(),
  gitOperationTimeoutMs: z.number().int().positive(),
});
export type BetaWorkspacePolicy = z.infer<typeof BetaWorkspacePolicySchema>;

export const BetaObservationPolicySchema = z.object({
  maxBrowserScreenshotBytes: z.number().int().positive(),
  maxBrowserConsoleEvents: z.number().int().positive(),
  maxBrowserNetworkEvents: z.number().int().positive(),
  maxBrowserDomBytes: z.number().int().positive(),
  maxCodeOutlineDepth: z.number().int().positive(),
  maxCodeOutlineItems: z.number().int().positive(),
  maxCodeReferences: z.number().int().positive(),
  maxCodeDiagnostics: z.number().int().positive(),
});
export type BetaObservationPolicy = z.infer<typeof BetaObservationPolicySchema>;

export const BetaSnapshotsPolicySchema = z.object({
  maxSnapshotBytes: z.number().int().positive(),
  snapshotExportTimeoutMs: z.number().int().positive(),
  snapshotImportTimeoutMs: z.number().int().positive(),
  snapshotTransferTimeoutMs: z.number().int().positive(),
});
export type BetaSnapshotsPolicy = z.infer<typeof BetaSnapshotsPolicySchema>;

export const BetaOperationsPolicySchema = z.object({
  defaultOperationTimeoutMs: z.number().int().positive(),
  minOperationHeadroomMs: z.number().int().positive(),
});
export type BetaOperationsPolicy = z.infer<typeof BetaOperationsPolicySchema>;

export const BaseBetaPolicySchema = z.object({
  projects: BetaProjectsPolicySchema,
  browser: BetaBrowserPolicySchema,
  deployments: BetaDeploymentsPolicySchema,
  workspace: BetaWorkspacePolicySchema,
  observation: BetaObservationPolicySchema,
  snapshots: BetaSnapshotsPolicySchema,
  operations: BetaOperationsPolicySchema,
});

export const BetaPolicySchema = BaseBetaPolicySchema.superRefine(
  (data, ctx) => {
    if (
      data.browser.maxActiveSessionsPerProject >
      data.browser.maxActiveSessionsPerUser
    ) {
      ctx.addIssue({
        code: "custom",
        message: `maxActiveSessionsPerProject (${data.browser.maxActiveSessionsPerProject}) cannot exceed maxActiveSessionsPerUser (${data.browser.maxActiveSessionsPerUser})`,
        path: ["browser", "maxActiveSessionsPerProject"],
      });
    }
    if (data.browser.sessionIdleTimeoutMs > data.browser.maxSessionDurationMs) {
      ctx.addIssue({
        code: "custom",
        message: `sessionIdleTimeoutMs (${data.browser.sessionIdleTimeoutMs}) cannot exceed maxSessionDurationMs (${data.browser.maxSessionDurationMs})`,
        path: ["browser", "sessionIdleTimeoutMs"],
      });
    }
    if (
      data.deployments.maxQueuedDeploymentsPerProject >
      data.deployments.maxQueuedDeploymentsPerUser
    ) {
      ctx.addIssue({
        code: "custom",
        message: `maxQueuedDeploymentsPerProject (${data.deployments.maxQueuedDeploymentsPerProject}) cannot exceed maxQueuedDeploymentsPerUser (${data.deployments.maxQueuedDeploymentsPerUser})`,
        path: ["deployments", "maxQueuedDeploymentsPerProject"],
      });
    }
    if (
      data.operations.minOperationHeadroomMs >=
      data.operations.defaultOperationTimeoutMs
    ) {
      ctx.addIssue({
        code: "custom",
        message: `minOperationHeadroomMs (${data.operations.minOperationHeadroomMs}) must be strictly less than defaultOperationTimeoutMs (${data.operations.defaultOperationTimeoutMs})`,
        path: ["operations", "minOperationHeadroomMs"],
      });
    }
    if (
      data.workspace.commandTimeoutMs >
      data.operations.defaultOperationTimeoutMs
    ) {
      ctx.addIssue({
        code: "custom",
        message: `commandTimeoutMs (${data.workspace.commandTimeoutMs}) cannot exceed defaultOperationTimeoutMs (${data.operations.defaultOperationTimeoutMs})`,
        path: ["workspace", "commandTimeoutMs"],
      });
    }
    if (
      data.workspace.devServerReadyTimeoutMs >
      data.operations.defaultOperationTimeoutMs
    ) {
      ctx.addIssue({
        code: "custom",
        message: `devServerReadyTimeoutMs (${data.workspace.devServerReadyTimeoutMs}) cannot exceed defaultOperationTimeoutMs (${data.operations.defaultOperationTimeoutMs})`,
        path: ["workspace", "devServerReadyTimeoutMs"],
      });
    }
    if (
      data.workspace.pnpmInstallTimeoutMs >
      data.operations.defaultOperationTimeoutMs
    ) {
      ctx.addIssue({
        code: "custom",
        message: `pnpmInstallTimeoutMs (${data.workspace.pnpmInstallTimeoutMs}) cannot exceed defaultOperationTimeoutMs (${data.operations.defaultOperationTimeoutMs})`,
        path: ["workspace", "pnpmInstallTimeoutMs"],
      });
    }
    if (
      data.snapshots.snapshotExportTimeoutMs >
      data.operations.defaultOperationTimeoutMs
    ) {
      ctx.addIssue({
        code: "custom",
        message: `snapshotExportTimeoutMs (${data.snapshots.snapshotExportTimeoutMs}) cannot exceed defaultOperationTimeoutMs (${data.operations.defaultOperationTimeoutMs})`,
        path: ["snapshots", "snapshotExportTimeoutMs"],
      });
    }
    if (
      data.snapshots.snapshotImportTimeoutMs >
      data.operations.defaultOperationTimeoutMs
    ) {
      ctx.addIssue({
        code: "custom",
        message: `snapshotImportTimeoutMs (${data.snapshots.snapshotImportTimeoutMs}) cannot exceed defaultOperationTimeoutMs (${data.operations.defaultOperationTimeoutMs})`,
        path: ["snapshots", "snapshotImportTimeoutMs"],
      });
    }
    if (
      data.snapshots.snapshotTransferTimeoutMs >
      data.operations.defaultOperationTimeoutMs
    ) {
      ctx.addIssue({
        code: "custom",
        message: `snapshotTransferTimeoutMs (${data.snapshots.snapshotTransferTimeoutMs}) cannot exceed defaultOperationTimeoutMs (${data.operations.defaultOperationTimeoutMs})`,
        path: ["snapshots", "snapshotTransferTimeoutMs"],
      });
    }
  },
);
export type BetaPolicy = z.infer<typeof BetaPolicySchema>;

export const BetaPolicyOverridesSchema = z
  .object({
    projects: BetaProjectsPolicySchema.partial().optional(),
    browser: BetaBrowserPolicySchema.partial().optional(),
    deployments: BetaDeploymentsPolicySchema.partial().optional(),
    workspace: BetaWorkspacePolicySchema.partial().optional(),
    observation: BetaObservationPolicySchema.partial().optional(),
    snapshots: BetaSnapshotsPolicySchema.partial().optional(),
    operations: BetaOperationsPolicySchema.partial().optional(),
  })
  .partial();
export type BetaPolicyOverrides = z.infer<typeof BetaPolicyOverridesSchema>;

/**
 * Authoritative default closed-beta safety limits.
 *
 * Targets ~20–30 closed-beta testers with conservative caps to prevent
 * runaway agent loops, resource exhaustion, and Cloudflare account concurrency contention.
 */
export const DEFAULT_BETA_POLICY: BetaPolicy = Object.freeze({
  projects: Object.freeze({
    maxProjectsPerWorkspace: 5,
  }),
  browser: Object.freeze({
    maxActiveSessionsPerProject: 1,
    maxActiveSessionsPerUser: 2,
    sessionIdleTimeoutMs: 60_000,
    maxSessionDurationMs: 600_000, // 10 minutes (matches Cloudflare keep_alive ceiling)
  }),
  deployments: Object.freeze({
    maxActiveDeploymentsPerProject: 1,
    maxQueuedDeploymentsPerProject: 2,
    maxQueuedDeploymentsPerUser: 5,
    deploymentTimeoutMs: 600_000, // 10 minutes
  }),
  workspace: Object.freeze({
    commandTimeoutMs: 60_000,
    maxOutputBytes: 1024 * 1024, // 1 MiB
    maxOutputLines: 2_000,
    devServerReadyTimeoutMs: 60_000,
    pnpmInstallTimeoutMs: 90_000,
    gitOperationTimeoutMs: 30_000,
  }),
  observation: Object.freeze({
    maxBrowserScreenshotBytes: 2 * 1024 * 1024, // 2 MiB
    maxBrowserConsoleEvents: 100,
    maxBrowserNetworkEvents: 100,
    maxBrowserDomBytes: 1024 * 1024, // 1 MiB
    maxCodeOutlineDepth: 5,
    maxCodeOutlineItems: 500,
    maxCodeReferences: 100,
    maxCodeDiagnostics: 100,
  }),
  snapshots: Object.freeze({
    maxSnapshotBytes: 10 * 1024 * 1024, // 10 MiB
    snapshotExportTimeoutMs: 60_000,
    snapshotImportTimeoutMs: 60_000,
    snapshotTransferTimeoutMs: 30_000,
  }),
  operations: Object.freeze({
    defaultOperationTimeoutMs: 120_000, // 2 minutes
    minOperationHeadroomMs: 1_000,
  }),
});

/**
 * Strictly parses a positive integer from string or number.
 * Rejects NaN, Infinity, negative values, 0, fractional numbers, and strings with trailing text.
 */
export function parsePositiveInteger(
  value: unknown,
  fieldName: string,
): number {
  if (value === undefined || value === null || value === "") {
    throw new Error(`Missing value for required integer field "${fieldName}"`);
  }

  let num: number;
  if (typeof value === "number") {
    num = value;
  } else if (typeof value === "string") {
    const trimmed = value.trim();
    if (!/^\d+$/.test(trimmed)) {
      throw new Error(
        `Invalid integer value for "${fieldName}": "${value}". Expected a positive decimal integer.`,
      );
    }
    num = Number(trimmed);
  } else {
    throw new Error(
      `Invalid type for "${fieldName}": expected number or string, received ${typeof value}`,
    );
  }

  if (!Number.isSafeInteger(num) || num <= 0) {
    throw new Error(
      `Invalid integer value for "${fieldName}": ${num}. Must be a safe positive integer (> 0).`,
    );
  }

  return num;
}

/**
 * Validates that all fields in BetaPolicy satisfy the Zod schema and cross-field invariants.
 */
export function validateBetaPolicy(quotaPolicy: BetaPolicy): void {
  BetaPolicySchema.parse(quotaPolicy);
}

/**
 * Resolves a complete, validated BetaPolicy by applying partial overrides
 * on top of DEFAULT_BETA_POLICY.
 */
export function resolveBetaPolicy(overrides?: BetaPolicyOverrides): BetaPolicy {
  if (!overrides || Object.keys(overrides).length === 0) {
    return DEFAULT_BETA_POLICY;
  }

  const merged = {
    projects: {
      ...DEFAULT_BETA_POLICY.projects,
      ...overrides.projects,
    },
    browser: {
      ...DEFAULT_BETA_POLICY.browser,
      ...overrides.browser,
    },
    deployments: {
      ...DEFAULT_BETA_POLICY.deployments,
      ...overrides.deployments,
    },
    workspace: {
      ...DEFAULT_BETA_POLICY.workspace,
      ...overrides.workspace,
    },
    observation: {
      ...DEFAULT_BETA_POLICY.observation,
      ...overrides.observation,
    },
    snapshots: {
      ...DEFAULT_BETA_POLICY.snapshots,
      ...overrides.snapshots,
    },
    operations: {
      ...DEFAULT_BETA_POLICY.operations,
      ...overrides.operations,
    },
  };

  const parsed = BetaPolicySchema.parse(merged);

  return Object.freeze({
    projects: Object.freeze(parsed.projects),
    browser: Object.freeze(parsed.browser),
    deployments: Object.freeze(parsed.deployments),
    workspace: Object.freeze(parsed.workspace),
    observation: Object.freeze(parsed.observation),
    snapshots: Object.freeze(parsed.snapshots),
    operations: Object.freeze(parsed.operations),
  });
}

/**
 * Resolves BetaPolicy from raw deploy-time / environment variables.
 * Environment variables use the canonical `BETA_QUOTA_*` naming prefix.
 */
export function resolveBetaPolicyFromEnv(
  rawEnv: Record<string, unknown> = {},
  overrides: BetaPolicyOverrides = {},
): BetaPolicy {
  const envOverrides: BetaPolicyOverrides = {
    projects: { ...overrides.projects },
    browser: { ...overrides.browser },
    deployments: { ...overrides.deployments },
    workspace: { ...overrides.workspace },
    observation: { ...overrides.observation },
    snapshots: { ...overrides.snapshots },
    operations: { ...overrides.operations },
  };

  if (rawEnv.BETA_QUOTA_MAX_PROJECTS_PER_WORKSPACE !== undefined) {
    envOverrides.projects = envOverrides.projects || {};
    envOverrides.projects.maxProjectsPerWorkspace = parsePositiveInteger(
      rawEnv.BETA_QUOTA_MAX_PROJECTS_PER_WORKSPACE,
      "BETA_QUOTA_MAX_PROJECTS_PER_WORKSPACE",
    );
  }

  if (rawEnv.BETA_QUOTA_MAX_ACTIVE_BROWSER_SESSIONS_PER_PROJECT !== undefined) {
    envOverrides.browser = envOverrides.browser || {};
    envOverrides.browser.maxActiveSessionsPerProject = parsePositiveInteger(
      rawEnv.BETA_QUOTA_MAX_ACTIVE_BROWSER_SESSIONS_PER_PROJECT,
      "BETA_QUOTA_MAX_ACTIVE_BROWSER_SESSIONS_PER_PROJECT",
    );
  }

  if (rawEnv.BETA_QUOTA_MAX_ACTIVE_BROWSER_SESSIONS_PER_USER !== undefined) {
    envOverrides.browser = envOverrides.browser || {};
    envOverrides.browser.maxActiveSessionsPerUser = parsePositiveInteger(
      rawEnv.BETA_QUOTA_MAX_ACTIVE_BROWSER_SESSIONS_PER_USER,
      "BETA_QUOTA_MAX_ACTIVE_BROWSER_SESSIONS_PER_USER",
    );
  }

  if (rawEnv.BETA_QUOTA_BROWSER_SESSION_IDLE_TIMEOUT_MS !== undefined) {
    envOverrides.browser = envOverrides.browser || {};
    envOverrides.browser.sessionIdleTimeoutMs = parsePositiveInteger(
      rawEnv.BETA_QUOTA_BROWSER_SESSION_IDLE_TIMEOUT_MS,
      "BETA_QUOTA_BROWSER_SESSION_IDLE_TIMEOUT_MS",
    );
  }

  if (rawEnv.BETA_QUOTA_BROWSER_MAX_SESSION_DURATION_MS !== undefined) {
    envOverrides.browser = envOverrides.browser || {};
    envOverrides.browser.maxSessionDurationMs = parsePositiveInteger(
      rawEnv.BETA_QUOTA_BROWSER_MAX_SESSION_DURATION_MS,
      "BETA_QUOTA_BROWSER_MAX_SESSION_DURATION_MS",
    );
  }

  if (rawEnv.BETA_QUOTA_MAX_ACTIVE_DEPLOYMENTS_PER_PROJECT !== undefined) {
    envOverrides.deployments = envOverrides.deployments || {};
    envOverrides.deployments.maxActiveDeploymentsPerProject =
      parsePositiveInteger(
        rawEnv.BETA_QUOTA_MAX_ACTIVE_DEPLOYMENTS_PER_PROJECT,
        "BETA_QUOTA_MAX_ACTIVE_DEPLOYMENTS_PER_PROJECT",
      );
  }

  if (rawEnv.BETA_QUOTA_MAX_QUEUED_DEPLOYMENTS_PER_PROJECT !== undefined) {
    envOverrides.deployments = envOverrides.deployments || {};
    envOverrides.deployments.maxQueuedDeploymentsPerProject =
      parsePositiveInteger(
        rawEnv.BETA_QUOTA_MAX_QUEUED_DEPLOYMENTS_PER_PROJECT,
        "BETA_QUOTA_MAX_QUEUED_DEPLOYMENTS_PER_PROJECT",
      );
  }

  if (rawEnv.BETA_QUOTA_MAX_QUEUED_DEPLOYMENTS_PER_USER !== undefined) {
    envOverrides.deployments = envOverrides.deployments || {};
    envOverrides.deployments.maxQueuedDeploymentsPerUser = parsePositiveInteger(
      rawEnv.BETA_QUOTA_MAX_QUEUED_DEPLOYMENTS_PER_USER,
      "BETA_QUOTA_MAX_QUEUED_DEPLOYMENTS_PER_USER",
    );
  }

  if (rawEnv.BETA_QUOTA_WORKSPACE_COMMAND_TIMEOUT_MS !== undefined) {
    envOverrides.workspace = envOverrides.workspace || {};
    envOverrides.workspace.commandTimeoutMs = parsePositiveInteger(
      rawEnv.BETA_QUOTA_WORKSPACE_COMMAND_TIMEOUT_MS,
      "BETA_QUOTA_WORKSPACE_COMMAND_TIMEOUT_MS",
    );
  }

  if (rawEnv.BETA_QUOTA_WORKSPACE_MAX_OUTPUT_BYTES !== undefined) {
    envOverrides.workspace = envOverrides.workspace || {};
    envOverrides.workspace.maxOutputBytes = parsePositiveInteger(
      rawEnv.BETA_QUOTA_WORKSPACE_MAX_OUTPUT_BYTES,
      "BETA_QUOTA_WORKSPACE_MAX_OUTPUT_BYTES",
    );
  }

  if (rawEnv.BETA_QUOTA_WORKSPACE_MAX_OUTPUT_LINES !== undefined) {
    envOverrides.workspace = envOverrides.workspace || {};
    envOverrides.workspace.maxOutputLines = parsePositiveInteger(
      rawEnv.BETA_QUOTA_WORKSPACE_MAX_OUTPUT_LINES,
      "BETA_QUOTA_WORKSPACE_MAX_OUTPUT_LINES",
    );
  }

  if (rawEnv.BETA_QUOTA_DEV_SERVER_READY_TIMEOUT_MS !== undefined) {
    envOverrides.workspace = envOverrides.workspace || {};
    envOverrides.workspace.devServerReadyTimeoutMs = parsePositiveInteger(
      rawEnv.BETA_QUOTA_DEV_SERVER_READY_TIMEOUT_MS,
      "BETA_QUOTA_DEV_SERVER_READY_TIMEOUT_MS",
    );
  }

  if (rawEnv.BETA_QUOTA_PNPM_INSTALL_TIMEOUT_MS !== undefined) {
    envOverrides.workspace = envOverrides.workspace || {};
    envOverrides.workspace.pnpmInstallTimeoutMs = parsePositiveInteger(
      rawEnv.BETA_QUOTA_PNPM_INSTALL_TIMEOUT_MS,
      "BETA_QUOTA_PNPM_INSTALL_TIMEOUT_MS",
    );
  }

  if (rawEnv.BETA_QUOTA_GIT_OPERATION_TIMEOUT_MS !== undefined) {
    envOverrides.workspace = envOverrides.workspace || {};
    envOverrides.workspace.gitOperationTimeoutMs = parsePositiveInteger(
      rawEnv.BETA_QUOTA_GIT_OPERATION_TIMEOUT_MS,
      "BETA_QUOTA_GIT_OPERATION_TIMEOUT_MS",
    );
  }

  if (rawEnv.BETA_QUOTA_MAX_SNAPSHOT_BYTES !== undefined) {
    envOverrides.snapshots = envOverrides.snapshots || {};
    envOverrides.snapshots.maxSnapshotBytes = parsePositiveInteger(
      rawEnv.BETA_QUOTA_MAX_SNAPSHOT_BYTES,
      "BETA_QUOTA_MAX_SNAPSHOT_BYTES",
    );
  }

  if (rawEnv.BETA_QUOTA_DEFAULT_OPERATION_TIMEOUT_MS !== undefined) {
    envOverrides.operations = envOverrides.operations || {};
    envOverrides.operations.defaultOperationTimeoutMs = parsePositiveInteger(
      rawEnv.BETA_QUOTA_DEFAULT_OPERATION_TIMEOUT_MS,
      "BETA_QUOTA_DEFAULT_OPERATION_TIMEOUT_MS",
    );
  }

  if (rawEnv.BETA_QUOTA_MIN_OPERATION_HEADROOM_MS !== undefined) {
    envOverrides.operations = envOverrides.operations || {};
    envOverrides.operations.minOperationHeadroomMs = parsePositiveInteger(
      rawEnv.BETA_QUOTA_MIN_OPERATION_HEADROOM_MS,
      "BETA_QUOTA_MIN_OPERATION_HEADROOM_MS",
    );
  }

  return resolveBetaPolicy(envOverrides);
}

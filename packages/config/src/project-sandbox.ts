import type { EnvironmentConfig } from "./environments.ts";
import { DEFAULT_RUNTIME_CONFIG, type RuntimeConfig } from "./policy.ts";

/** Native Container startup policy, shared by runtime and generated config. */
export const PROJECT_SANDBOX_POLICY = Object.freeze({
  imageKey: "project",
  // Native scheduling cannot reproduce the former basic (0.25 vCPU) size.
  // standard-1 is the smallest supported native size above basic's 1 GiB;
  // lite's 256 MiB is insufficient for the generated Vite/workerd/tsserver.
  instance: "standard-1" as const,
  startupEnv: Object.freeze({
    PATH: "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
    HOME: "/root",
  }),
});

export function projectSandboxContainerConfig(config: EnvironmentConfig) {
  validateSandboxMaintenanceTiming(
    config.sandboxSleepAfter,
    DEFAULT_RUNTIME_CONFIG,
  );
  return {
    class_name: "ProjectSandbox",
    name: `vibeeasy-${config.environment}-project-sandbox`,
    scheduling_policy: "durable_object" as const,
    images: {
      [PROJECT_SANDBOX_POLICY.imageKey]: {
        dockerfile: "./Dockerfile",
        build_context: "../..",
      },
    },
  };
}

/** Trusted source/migration compute has no IDE or customer-code entrypoint. */
export function productionMigrationContainerConfig(config: EnvironmentConfig) {
  return {
    class_name: "ProductionMigrationRunner",
    name: `vibeeasy-${config.environment}-production-migrations`,
    scheduling_policy: "durable_object" as const,
    images: {
      migration: {
        dockerfile: "./Migrations.Dockerfile",
        build_context: "../..",
      },
    },
  };
}

/** Provider timeout ceiling is a correctness constraint, not a tuning knob. */
export function sandboxInactivityTimeoutMs(duration: string): number {
  const match = /^(\d+)(s|m|h)$/.exec(duration);
  if (!match) throw new TypeError("Invalid Sandbox inactivity duration");
  const units = { s: 1_000, m: 60_000, h: 3_600_000 };
  const milliseconds = Number(match[1]) * units[match[2] as keyof typeof units];
  if (
    !Number.isSafeInteger(milliseconds) ||
    milliseconds <= 0 ||
    milliseconds > 6 * 3_600_000
  )
    throw new RangeError(
      "Sandbox inactivity duration must be positive and at most six hours",
    );
  return milliseconds;
}

/** Deployment projection must leave one complete admission/checkpoint/retry window before fallback. */
export function validateSandboxMaintenanceTiming(
  duration: string,
  runtime: RuntimeConfig,
): void {
  const fallbackMs = sandboxInactivityTimeoutMs(duration);
  const requiredMs =
    runtime.maintenance.idleRetirementDelayMs +
    runtime.coordinator.admissionWaitMs +
    runtime.operations.checkpointTimeoutMs +
    runtime.maintenance.alarmRetryDelayMs;
  if (fallbackMs <= requiredMs)
    throw new RangeError(
      "Sandbox inactivity fallback must exceed idle retirement plus admission, checkpoint and retry budgets",
    );
}

/** Credential-free deployment compute, never reused for migration execution. */
export function deploymentBuildContainerConfig(config: EnvironmentConfig) {
  return {
    class_name: "DeploymentBuildRunner",
    name: `vibeeasy-${config.environment}-deployment-builds`,
    scheduling_policy: "durable_object" as const,
    images: {
      build: { dockerfile: "./Builds.Dockerfile", build_context: "../.." },
    },
  };
}

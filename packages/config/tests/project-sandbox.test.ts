import { describe, expect, it } from "vitest";
import { getEnvironmentConfig } from "../src/environments.ts";
import { DEFAULT_RUNTIME_CONFIG } from "../src/policy.ts";
import {
  projectSandboxContainerConfig,
  sandboxInactivityTimeoutMs,
  validateSandboxMaintenanceTiming,
} from "../src/project-sandbox.ts";

describe("ProjectSandbox native policy", () => {
  it("uses distinct environment application names and the canonical root build context", () => {
    const configs = ["local", "development", "production", "test"].map((name) =>
      projectSandboxContainerConfig(getEnvironmentConfig(name)),
    );
    expect(new Set(configs.map((config) => config.name)).size).toBe(4);
    for (const config of configs) {
      expect(config).toMatchObject({
        class_name: "ProjectSandbox",
        scheduling_policy: "durable_object",
        images: {
          project: { dockerfile: "./Dockerfile", build_context: "../.." },
        },
      });
      expect(config).not.toHaveProperty("instance_type");
      expect(config).not.toHaveProperty("max_instances");
      expect(config).not.toHaveProperty("image");
    }
  });

  it("validates the native inactivity ceiling instead of accepting arbitrary duration strings", () => {
    expect(sandboxInactivityTimeoutMs("2m")).toBe(120_000);
    expect(sandboxInactivityTimeoutMs("6h")).toBe(21_600_000);
    for (const invalid of [
      "0s",
      "7h",
      "forever",
      "-1m",
      "1.5m",
      "99999999999999999999h",
    ])
      expect(() => sandboxInactivityTimeoutMs(invalid)).toThrow();
  });
});

it("leaves a full checkpoint retry window between normal retirement and every environment fallback", () => {
  for (const name of ["local", "development", "production", "test"])
    expect(() =>
      validateSandboxMaintenanceTiming(
        getEnvironmentConfig(name).sandboxSleepAfter,
        DEFAULT_RUNTIME_CONFIG,
      ),
    ).not.toThrow();
  expect(() =>
    validateSandboxMaintenanceTiming("450s", DEFAULT_RUNTIME_CONFIG),
  ).toThrow();
  expect(() =>
    validateSandboxMaintenanceTiming("2m", DEFAULT_RUNTIME_CONFIG),
  ).toThrow();
});

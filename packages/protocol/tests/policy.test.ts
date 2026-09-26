import { describe, expect, it } from "vitest";
import {
  DEFAULT_BETA_POLICY,
  parsePositiveInteger,
  resolveBetaPolicy,
  resolveBetaPolicyFromEnv,
  validateBetaPolicy,
} from "../src/policy.js";

describe("Beta Quota Policy Foundation", () => {
  it("provides complete and frozen default policy with documented units", () => {
    expect(DEFAULT_BETA_POLICY).toBeDefined();
    expect(Object.isFrozen(DEFAULT_BETA_POLICY)).toBe(true);

    // Projects domain (Task 79)
    expect(DEFAULT_BETA_POLICY.projects.maxProjectsPerWorkspace).toBe(5);

    // Browser domain (Task 80)
    expect(DEFAULT_BETA_POLICY.browser.maxActiveSessionsPerProject).toBe(1);
    expect(DEFAULT_BETA_POLICY.browser.maxActiveSessionsPerUser).toBe(2);
    expect(DEFAULT_BETA_POLICY.browser.sessionIdleTimeoutMs).toBe(60_000);
    expect(DEFAULT_BETA_POLICY.browser.maxSessionDurationMs).toBe(600_000);

    // Deployments domain (Task 81)
    expect(DEFAULT_BETA_POLICY.deployments.maxActiveDeploymentsPerProject).toBe(
      1,
    );
    expect(DEFAULT_BETA_POLICY.deployments.maxQueuedDeploymentsPerProject).toBe(
      2,
    );
    expect(DEFAULT_BETA_POLICY.deployments.maxQueuedDeploymentsPerUser).toBe(5);
    expect(DEFAULT_BETA_POLICY.deployments.deploymentTimeoutMs).toBe(600_000);

    // Workspace domain (Task 82)
    expect(DEFAULT_BETA_POLICY.workspace.commandTimeoutMs).toBe(60_000);
    expect(DEFAULT_BETA_POLICY.workspace.maxOutputBytes).toBe(1_048_576);
    expect(DEFAULT_BETA_POLICY.workspace.maxOutputLines).toBe(2_000);
    expect(DEFAULT_BETA_POLICY.workspace.devServerReadyTimeoutMs).toBe(60_000);
    expect(DEFAULT_BETA_POLICY.workspace.pnpmInstallTimeoutMs).toBe(90_000);
    expect(DEFAULT_BETA_POLICY.workspace.gitOperationTimeoutMs).toBe(30_000);

    // Observation domain (Task 83)
    expect(DEFAULT_BETA_POLICY.observation.maxBrowserScreenshotBytes).toBe(
      2_097_152,
    );
    expect(DEFAULT_BETA_POLICY.observation.maxBrowserConsoleEvents).toBe(100);
    expect(DEFAULT_BETA_POLICY.observation.maxBrowserNetworkEvents).toBe(100);
    expect(DEFAULT_BETA_POLICY.observation.maxBrowserDomBytes).toBe(1_048_576);
    expect(DEFAULT_BETA_POLICY.observation.maxCodeOutlineDepth).toBe(5);
    expect(DEFAULT_BETA_POLICY.observation.maxCodeOutlineItems).toBe(500);
    expect(DEFAULT_BETA_POLICY.observation.maxCodeReferences).toBe(100);
    expect(DEFAULT_BETA_POLICY.observation.maxCodeDiagnostics).toBe(100);

    // Snapshots domain (Tasks 84-87)
    expect(DEFAULT_BETA_POLICY.snapshots.maxSnapshotBytes).toBe(10_485_760);
    expect(DEFAULT_BETA_POLICY.snapshots.snapshotExportTimeoutMs).toBe(60_000);
    expect(DEFAULT_BETA_POLICY.snapshots.snapshotImportTimeoutMs).toBe(60_000);
    expect(DEFAULT_BETA_POLICY.snapshots.snapshotTransferTimeoutMs).toBe(
      30_000,
    );

    // Operations domain (deadlines & headroom)
    expect(DEFAULT_BETA_POLICY.operations.defaultOperationTimeoutMs).toBe(
      120_000,
    );
    expect(DEFAULT_BETA_POLICY.operations.minOperationHeadroomMs).toBe(1_000);
  });

  describe("parsePositiveInteger", () => {
    it("accepts valid numbers and numeric strings", () => {
      expect(parsePositiveInteger(10, "test")).toBe(10);
      expect(parsePositiveInteger("42", "test")).toBe(42);
      expect(parsePositiveInteger("  100  ", "test")).toBe(100);
    });

    it("rejects non-integers, negative numbers, and zero", () => {
      expect(() => parsePositiveInteger(0, "test")).toThrow(
        /safe positive integer/,
      );
      expect(() => parsePositiveInteger(-5, "test")).toThrow(
        /safe positive integer/,
      );
      expect(() => parsePositiveInteger(3.14, "test")).toThrow(
        /safe positive integer/,
      );
      expect(() => parsePositiveInteger(Number.NaN, "test")).toThrow(
        /safe positive integer/,
      );
      expect(() =>
        parsePositiveInteger(Number.POSITIVE_INFINITY, "test"),
      ).toThrow(/safe positive integer/);
    });

    it("rejects strings with letters or invalid characters", () => {
      expect(() => parsePositiveInteger("10junk", "test")).toThrow(
        /positive decimal integer/,
      );
      expect(() => parsePositiveInteger("abc", "test")).toThrow(
        /positive decimal integer/,
      );
      expect(() => parsePositiveInteger("10.5", "test")).toThrow(
        /positive decimal integer/,
      );
      expect(() => parsePositiveInteger("-10", "test")).toThrow(
        /positive decimal integer/,
      );
    });

    it("rejects missing or empty values", () => {
      expect(() => parsePositiveInteger(undefined, "test")).toThrow(
        /Missing value/,
      );
      expect(() => parsePositiveInteger(null, "test")).toThrow(/Missing value/);
      expect(() => parsePositiveInteger("", "test")).toThrow(/Missing value/);
    });
  });

  describe("validateBetaPolicy & cross-field invariants", () => {
    it("validates the default policy without throwing", () => {
      expect(() => validateBetaPolicy(DEFAULT_BETA_POLICY)).not.toThrow();
    });

    it("enforces browser sessions per project <= per user", () => {
      const invalid = {
        ...DEFAULT_BETA_POLICY,
        browser: {
          ...DEFAULT_BETA_POLICY.browser,
          maxActiveSessionsPerProject: 5,
          maxActiveSessionsPerUser: 2,
        },
      };
      expect(() => validateBetaPolicy(invalid)).toThrow(
        /maxActiveSessionsPerProject \(5\) cannot exceed maxActiveSessionsPerUser \(2\)/,
      );
    });

    it("enforces browser idle timeout <= max session duration", () => {
      const invalid = {
        ...DEFAULT_BETA_POLICY,
        browser: {
          ...DEFAULT_BETA_POLICY.browser,
          sessionIdleTimeoutMs: 700_000,
          maxSessionDurationMs: 600_000,
        },
      };
      expect(() => validateBetaPolicy(invalid)).toThrow(
        /sessionIdleTimeoutMs \(700000\) cannot exceed maxSessionDurationMs \(600000\)/,
      );
    });

    it("enforces queued deployments per project <= per user", () => {
      const invalid = {
        ...DEFAULT_BETA_POLICY,
        deployments: {
          ...DEFAULT_BETA_POLICY.deployments,
          maxQueuedDeploymentsPerProject: 10,
          maxQueuedDeploymentsPerUser: 5,
        },
      };
      expect(() => validateBetaPolicy(invalid)).toThrow(
        /maxQueuedDeploymentsPerProject \(10\) cannot exceed maxQueuedDeploymentsPerUser \(5\)/,
      );
    });

    it("enforces headroom < defaultOperationTimeoutMs", () => {
      const invalid = {
        ...DEFAULT_BETA_POLICY,
        operations: {
          defaultOperationTimeoutMs: 10_000,
          minOperationHeadroomMs: 10_000,
        },
      };
      expect(() => validateBetaPolicy(invalid)).toThrow(
        /minOperationHeadroomMs \(10000\) must be strictly less than defaultOperationTimeoutMs \(10000\)/,
      );
    });

    it("enforces command timeout <= defaultOperationTimeoutMs", () => {
      const invalid = {
        ...DEFAULT_BETA_POLICY,
        workspace: {
          ...DEFAULT_BETA_POLICY.workspace,
          commandTimeoutMs: 150_000,
        },
        operations: {
          ...DEFAULT_BETA_POLICY.operations,
          defaultOperationTimeoutMs: 120_000,
        },
      };
      expect(() => validateBetaPolicy(invalid)).toThrow(
        /commandTimeoutMs \(150000\) cannot exceed defaultOperationTimeoutMs \(120000\)/,
      );
    });
  });

  describe("resolveBetaPolicy", () => {
    it("returns default policy when no overrides are given", () => {
      const resolved = resolveBetaPolicy();
      expect(resolved).toEqual(DEFAULT_BETA_POLICY);
      expect(Object.isFrozen(resolved)).toBe(true);
    });

    it("applies typed partial overrides cleanly", () => {
      const resolved = resolveBetaPolicy({
        projects: {
          maxProjectsPerWorkspace: 10,
        },
        workspace: {
          commandTimeoutMs: 45_000,
        },
      });

      expect(resolved.projects.maxProjectsPerWorkspace).toBe(10);
      expect(resolved.workspace.commandTimeoutMs).toBe(45_000);
      expect(resolved.workspace.maxOutputBytes).toBe(
        DEFAULT_BETA_POLICY.workspace.maxOutputBytes,
      );
      expect(resolved.browser.maxActiveSessionsPerProject).toBe(
        DEFAULT_BETA_POLICY.browser.maxActiveSessionsPerProject,
      );
    });
  });

  describe("resolveBetaPolicyFromEnv", () => {
    it("resolves defaults when env is empty", () => {
      const resolved = resolveBetaPolicyFromEnv({});
      expect(resolved).toEqual(DEFAULT_BETA_POLICY);
    });

    it("parses valid env variables", () => {
      const env = {
        BETA_QUOTA_MAX_PROJECTS_PER_WORKSPACE: "8",
        BETA_QUOTA_MAX_ACTIVE_BROWSER_SESSIONS_PER_PROJECT: "2",
        BETA_QUOTA_MAX_ACTIVE_BROWSER_SESSIONS_PER_USER: "4",
        BETA_QUOTA_WORKSPACE_COMMAND_TIMEOUT_MS: "30000",
      };
      const resolved = resolveBetaPolicyFromEnv(env);
      expect(resolved.projects.maxProjectsPerWorkspace).toBe(8);
      expect(resolved.browser.maxActiveSessionsPerProject).toBe(2);
      expect(resolved.browser.maxActiveSessionsPerUser).toBe(4);
      expect(resolved.workspace.commandTimeoutMs).toBe(30_000);
    });

    it("fails closed on invalid env strings", () => {
      expect(() =>
        resolveBetaPolicyFromEnv({
          BETA_QUOTA_MAX_PROJECTS_PER_WORKSPACE: "-1",
        }),
      ).toThrow(/Expected a positive decimal integer/);

      expect(() =>
        resolveBetaPolicyFromEnv({
          BETA_QUOTA_MAX_PROJECTS_PER_WORKSPACE: -1,
        }),
      ).toThrow(/Must be a safe positive integer/);

      expect(() =>
        resolveBetaPolicyFromEnv({
          BETA_QUOTA_MAX_PROJECTS_PER_WORKSPACE: "5junk",
        }),
      ).toThrow(/Expected a positive decimal integer/);

      expect(() =>
        resolveBetaPolicyFromEnv({
          BETA_QUOTA_MAX_ACTIVE_BROWSER_SESSIONS_PER_PROJECT: "10",
          BETA_QUOTA_MAX_ACTIVE_BROWSER_SESSIONS_PER_USER: "2",
        }),
      ).toThrow(
        /maxActiveSessionsPerProject \(10\) cannot exceed maxActiveSessionsPerUser \(2\)/,
      );
    });
  });
});

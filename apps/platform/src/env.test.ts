import { DEFAULT_BETA_POLICY } from "@vibeeasy/protocol";
import { describe, expect, it } from "vitest";
import { type Env, getBetaPolicy } from "./env.js";

describe("getBetaPolicy", () => {
  it("returns default beta policy when env has no quota overrides", () => {
    const env = {} as Env;
    const quotaPolicy = getBetaPolicy(env);
    expect(quotaPolicy).toEqual(DEFAULT_BETA_POLICY);
  });

  it("memoizes resolved policy on the same env instance", () => {
    const env = {} as Env;
    const policy1 = getBetaPolicy(env);
    const policy2 = getBetaPolicy(env);
    expect(policy1).toBe(policy2);
  });

  it("respects pre-injected BETA_POLICY object", () => {
    const custom = {
      ...DEFAULT_BETA_POLICY,
      projects: { maxProjectsPerWorkspace: 42 },
    };
    const env = { BETA_POLICY: custom } as Env;
    const quotaPolicy = getBetaPolicy(env);
    expect(quotaPolicy.projects.maxProjectsPerWorkspace).toBe(42);
  });

  it("resolves and parses BETA_QUOTA_* env string overrides", () => {
    const env = {
      BETA_QUOTA_MAX_PROJECTS_PER_WORKSPACE: "8",
      BETA_QUOTA_MAX_ACTIVE_BROWSER_SESSIONS_PER_PROJECT: "2",
      BETA_QUOTA_MAX_ACTIVE_BROWSER_SESSIONS_PER_USER: "4",
      BETA_QUOTA_WORKSPACE_COMMAND_TIMEOUT_MS: "30000",
    } as Env;
    const quotaPolicy = getBetaPolicy(env);
    expect(quotaPolicy.projects.maxProjectsPerWorkspace).toBe(8);
    expect(quotaPolicy.browser.maxActiveSessionsPerProject).toBe(2);
    expect(quotaPolicy.browser.maxActiveSessionsPerUser).toBe(4);
    expect(quotaPolicy.workspace.commandTimeoutMs).toBe(30_000);
  });

  it("fails closed on invalid BETA_QUOTA_* values", () => {
    const env = {
      BETA_QUOTA_MAX_PROJECTS_PER_WORKSPACE: "invalid",
    } as Env;
    expect(() => getBetaPolicy(env)).toThrow(
      /Expected a positive decimal integer/,
    );
  });
});

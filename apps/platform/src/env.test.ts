import { DEFAULT_QUOTA_POLICY } from "@vibeeasy/config";
import { describe, expect, it } from "vitest";
import { type Env, getQuotaPolicy, getRuntimeConfig } from "./env.js";

describe("getQuotaPolicy", () => {
  it("returns default quota policy when env has no quota overrides", () => {
    const env = {} as Env;
    const quotaPolicy = getQuotaPolicy(env);
    expect(quotaPolicy).toEqual(DEFAULT_QUOTA_POLICY);
  });

  it("memoizes resolved policy on the same env instance", () => {
    const env = {} as Env;
    const policy1 = getQuotaPolicy(env);
    const policy2 = getQuotaPolicy(env);
    expect(policy1).toBe(policy2);
  });

  it("respects pre-injected QUOTA_POLICY object", () => {
    const custom = {
      ...DEFAULT_QUOTA_POLICY,
      projects: { maxProjectsPerWorkspace: 42 },
    };
    const env = { QUOTA_POLICY: custom } as Env;
    const quotaPolicy = getQuotaPolicy(env);
    expect(quotaPolicy.projects.maxProjectsPerWorkspace).toBe(42);
  });

  it("resolves and parses VIBEEASY_QUOTA_* env string overrides", () => {
    const env = {
      VIBEEASY_QUOTA_MAX_PROJECTS_PER_WORKSPACE: "8",
      VIBEEASY_QUOTA_MAX_ACTIVE_BROWSER_SESSIONS_PER_PROJECT: "2",
      VIBEEASY_QUOTA_MAX_ACTIVE_BROWSER_SESSIONS_PER_USER: "4",
      VIBEEASY_QUOTA_WORKSPACE_COMMAND_TIMEOUT_MS: "30000",
    } as Env;
    const quotaPolicy = getQuotaPolicy(env);
    expect(quotaPolicy.projects.maxProjectsPerWorkspace).toBe(8);
    expect(quotaPolicy.browser.maxActiveSessionsPerProject).toBe(2);
    expect(quotaPolicy.browser.maxActiveSessionsPerUser).toBe(4);
    expect(getRuntimeConfig(env).workspace.commandTimeoutMs).toBe(30_000);
  });

  it("fails closed on invalid VIBEEASY_QUOTA_* values", () => {
    const env = {
      VIBEEASY_QUOTA_MAX_PROJECTS_PER_WORKSPACE: "invalid",
    } as Env;
    expect(() => getQuotaPolicy(env)).toThrow(
      /Expected a positive decimal integer/,
    );
  });
});

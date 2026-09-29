import { encodeId, formatProjectId, newUuidV7 } from "@vibeeasy/contracts";
import { describe, expect, it, vi } from "vitest";

vi.mock("@cloudflare/sandbox", () => ({
  Sandbox: class {},
  ContainerProxy: class {},
  getSandbox: vi.fn(),
}));

import app from "./index.js";
import { classifyRequestHost, isControlPlaneHost } from "./routing.js";

describe("platform host routing and trust boundary (Task 67)", () => {
  const sandboxHostname = "sandbox.vibeeasy.dev";
  const rawUuid = newUuidV7();
  const projectId = formatProjectId(rawUuid);
  const payload = projectId.slice(4);
  const validPreviewHost = `project-${payload}.${sandboxHostname}`;

  const devEnv = {
    SANDBOX_HOSTNAME: sandboxHostname,
    VIBEEASY_ENVIRONMENT: "local",
    SANDBOX_ACCESS_SECRET: "test-secret-at-least-thirty-two-bytes",
  } as never;

  const prodEnv = {
    SANDBOX_HOSTNAME: "sandbox.vibeeasy.com",
    PLATFORM_URL: "https://api.vibeeasy.com",
    VIBEEASY_ENVIRONMENT: "production",
    SANDBOX_ACCESS_SECRET: "test-secret-at-least-thirty-two-bytes",
  } as never;

  it("classifies only first-level canonical development preview hosts", () => {
    const env = {
      SANDBOX_HOSTNAME: "vibeeasy.dev",
      PREVIEW_HOST_PREFIX: "p-",
      PLATFORM_URL: "https://api-dev.vibeeasy.dev",
      VIBEEASY_ENVIRONMENT: "development",
    } as never;
    const host = `p-${payload}.vibeeasy.dev`;
    expect(classifyRequestHost(new URL(`https://${host}/`), env).kind).toBe(
      "preview_project",
    );
    expect(
      classifyRequestHost(new URL("https://api-dev.vibeeasy.dev/"), env),
    ).toEqual({ kind: "control_plane" });
    expect(
      classifyRequestHost(new URL("https://vibeeasy.dev/s/token"), env),
    ).toEqual({ kind: "unknown" });
    for (const bad of [
      `project-${payload}.vibeeasy.dev`,
      `p-${payload}.sandbox-dev.vibeeasy.dev`,
      "sandbox-dev.vibeeasy.dev",
      "random.vibeeasy.dev",
      "auth-dev.vibeeasy.dev",
      "apps.vibeeasy.dev",
      `p-${payload}.vibeeasy.dev.`,
    ]) {
      expect(
        classifyRequestHost(new URL(`https://${bad}/`), env).kind,
      ).not.toBe("preview_project");
    }
  });

  describe("host classification", () => {
    it("classifies canonical control-plane host correctly", () => {
      const url = new URL("https://api.vibeeasy.dev/health");
      const classification = classifyRequestHost(url, devEnv);
      expect(classification).toEqual({ kind: "control_plane" });
    });

    it("classifies canonical project preview host and extracts trusted project identity", () => {
      const url = new URL(`https://${validPreviewHost}/`);
      const classification = classifyRequestHost(url, devEnv);
      expect(classification.kind).toBe("preview_project");
      if (classification.kind === "preview_project") {
        expect(classification.project.projectId).toBe(projectId);
        expect(classification.project.projectInternalId).toBe(rawUuid);
        expect(classification.project.hostname).toBe(validPreviewHost);
      }
    });

    it("classifies legacy shared sandbox hostname as preview_shared", () => {
      const url = new URL(`https://${sandboxHostname}/s/token/`);
      const classification = classifyRequestHost(url, devEnv);
      expect(classification).toEqual({ kind: "preview_shared" });
    });

    it("fails closed on unknown hosts", () => {
      const unknownHosts = [
        "https://evil.com/health",
        "https://random.vibeeasy.dev/health",
        "https://apps.vibeeasy.dev/health",
        "https://attacker.com/v1/projects",
      ];
      for (const rawUrl of unknownHosts) {
        const url = new URL(rawUrl);
        expect(classifyRequestHost(url, devEnv)).toEqual({ kind: "unknown" });
      }
    });

    it("fails closed on non-canonical, trailing-dot, and malformed preview hosts", () => {
      const badUrls = [
        // Trailing dot on control plane
        "https://api.vibeeasy.dev./health",
        // Trailing dot on preview host
        `https://${validPreviewHost}./`,
        // Trailing dot on shared sandbox host
        `https://${sandboxHostname}./`,
        // Malformed project payload length
        `https://project-${payload}extra.${sandboxHostname}/`,
        `https://project-short.${sandboxHostname}/`,
        // Non-UUIDv7 ID payload
        `https://project-00000000000000000000000000.${sandboxHostname}/`,
        // Raw internal UUID in host instead of canonical Crockford payload
        `https://project-${rawUuid}.${sandboxHostname}/`,
        // Display name / slug instead of public ID payload
        `https://project-my-sample-app.${sandboxHostname}/`,
        // Wrong base host
        `https://project-${payload}.other.com/`,
        `https://project-${payload}.vibeeasy.dev/`,
        // Extra DNS subdomain label
        `https://sub.${validPreviewHost}/`,
        `https://project-${payload}.sub.${sandboxHostname}/`,
      ];

      for (const badUrl of badUrls) {
        let url: URL;
        try {
          url = new URL(badUrl);
        } catch {
          continue;
        }
        expect(
          classifyRequestHost(url, devEnv),
          `Expected unknown for ${badUrl}`,
        ).toEqual({ kind: "unknown" });
      }
    });

    it("strictly separates local-dev and production host policies", () => {
      // In production, localhost and 127.0.0.1 MUST fail closed
      const localhostUrl = new URL("http://localhost:8787/health");
      const loopbackUrl = new URL("http://127.0.0.1:8787/health");
      const devHostUrl = new URL("https://api.vibeeasy.dev/health");
      const prodHostUrl = new URL("https://api.vibeeasy.com/health");

      expect(classifyRequestHost(localhostUrl, prodEnv)).toEqual({
        kind: "unknown",
      });
      expect(classifyRequestHost(loopbackUrl, prodEnv)).toEqual({
        kind: "unknown",
      });
      expect(classifyRequestHost(devHostUrl, prodEnv)).toEqual({
        kind: "unknown",
      });
      expect(classifyRequestHost(prodHostUrl, prodEnv)).toEqual({
        kind: "control_plane",
      });

      // In local dev, localhost and 127.0.0.1 are permitted
      expect(classifyRequestHost(localhostUrl, devEnv)).toEqual({
        kind: "control_plane",
      });
      expect(classifyRequestHost(loopbackUrl, devEnv)).toEqual({
        kind: "control_plane",
      });
    });
  });

  describe("Worker routing trust boundary", () => {
    it("ignores caller-supplied forwarding headers when routing", async () => {
      // Attacker sends request to evil.com attempting to spoof control plane
      const spoofedApi = await app.request(
        "https://evil.com/health",
        {
          headers: {
            "X-Forwarded-Host": "api.vibeeasy.dev",
            "X-Original-Host": "api.vibeeasy.dev",
            Forwarded: "host=api.vibeeasy.dev",
          },
        },
        devEnv,
      );
      expect(spoofedApi.status).toBe(404);

      // Attacker sends request to evil.com attempting to spoof project preview
      const spoofedPreview = await app.request(
        "https://evil.com/s/fake-token/",
        {
          headers: {
            "X-Forwarded-Host": validPreviewHost,
            "X-Original-Host": validPreviewHost,
          },
        },
        devEnv,
      );
      expect(spoofedPreview.status).toBe(404);

      // Request to project A cannot be switched to project B via forwarding headers
      const projectAUuid = newUuidV7();
      const projectAId = formatProjectId(projectAUuid);
      const projectAHost = `project-${projectAId.slice(4)}.${sandboxHostname}`;

      const projectBUuid = newUuidV7();
      const projectBId = formatProjectId(projectBUuid);
      const projectBHost = `project-${projectBId.slice(4)}.${sandboxHostname}`;

      const classification = classifyRequestHost(
        new URL(`https://${projectAHost}/`),
        devEnv,
      );
      expect(classification.kind).toBe("preview_project");
      if (classification.kind === "preview_project") {
        expect(classification.project.projectId).toBe(projectAId);
        expect(classification.project.projectId).not.toBe(projectBId);
      }

      const spoofedSwitch = await app.request(
        `https://${projectAHost}/s/fake-token/`,
        {
          headers: {
            "X-Forwarded-Host": projectBHost,
            "X-Original-Host": projectBHost,
          },
        },
        devEnv,
      );
      expect(spoofedSwitch.status).toBe(404);
    });

    it("control-plane host never dispatches preview routes", async () => {
      const response = await app.request(
        "https://api.vibeeasy.dev/s/some-token/",
        { method: "GET" },
        devEnv,
      );
      expect(response.status).toBe(404);
    });

    it("returns 404 for unknown platform hosts without host enumeration leak", async () => {
      const response = await app.request(
        "https://unauthorized-domain.com/v1/projects",
        { method: "GET" },
        devEnv,
      );
      expect(response.status).toBe(404);
    });
  });
});

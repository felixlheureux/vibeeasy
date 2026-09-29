import { formatProjectId, newUuidV7 } from "@vibeeasy/contracts";
import { describe, expect, it, vi } from "vitest";

vi.mock("@cloudflare/sandbox", () => ({
  Sandbox: class {},
  ContainerProxy: class {},
  getSandbox: vi.fn(),
}));

import app from "../index.js";
import { classifyRequestHost } from "../routing.js";

describe("flat development preview ingress", () => {
  const projectId = formatProjectId(newUuidV7());
  const payload = projectId.slice(4);
  const previewHost = `p-${payload}.vibeeasy.dev`;
  const env = {
    SANDBOX_HOSTNAME: "vibeeasy.dev",
    PREVIEW_HOST_PREFIX: "p-",
    PLATFORM_URL: "https://api-dev.vibeeasy.dev",
    VIBEEASY_ENVIRONMENT: "development",
    SANDBOX_ACCESS_SECRET: "test-secret-at-least-thirty-two-bytes",
  } as never;

  it("classifies the canonical first-level Project preview", () => {
    const result = classifyRequestHost(new URL(`https://${previewHost}/`), env);
    expect(result.kind).toBe("preview_project");
    if (result.kind === "preview_project") {
      expect(result.project.projectId).toBe(projectId);
    }
  });

  it("rejects legacy, malformed, nested, and reserved hosts", async () => {
    for (const host of [
      `project-${payload}.vibeeasy.dev`,
      `p-${payload}.sandbox-dev.vibeeasy.dev`,
      `p-${payload}.sandbox-dev.vibeeasy.workers.dev`,
      `p-${payload}extra.vibeeasy.dev`,
      "p-short.vibeeasy.dev",
      "random.vibeeasy.dev",
      "auth-dev.vibeeasy.dev",
      "apps.vibeeasy.dev",
      "www.vibeeasy.dev",
      `sub.${previewHost}`,
      `p-${payload}.other.dev`,
      `${previewHost}.`,
    ]) {
      expect(classifyRequestHost(new URL(`https://${host}/`), env)).toEqual({
        kind: "unknown",
      });
      const response = await app.request(`https://${host}/`, {}, env);
      expect(response.status).toBe(404);
    }
  });
});

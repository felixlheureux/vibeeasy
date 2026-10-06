import { formatProjectId, newUuidV7 } from "@vibeeasy/contracts";
import { describe, expect, it } from "vitest";

import app from "../index.js";
import { classifyRequestHost } from "../routing.js";

describe("dedicated development preview ingress", () => {
  const projectId = formatProjectId(newUuidV7());
  const payload = projectId.slice(4);
  const previewHost = `prj-${payload}.preview.vibeeasy.dev`;
  const env = {
    PREVIEW_BASE_HOST: "preview.vibeeasy.dev",
    PREVIEW_HOST_PREFIX: "prj-",
    PLATFORM_URL: "https://api-dev.vibeeasy.dev",
    VIBEEASY_ENVIRONMENT: "development",
    SANDBOX_ACCESS_SECRET: "test-secret-at-least-thirty-two-bytes",
  } as never;

  it("classifies the canonical dedicated Project preview", () => {
    const result = classifyRequestHost(new URL(`https://${previewHost}/`), env);
    expect(result.kind).toBe("preview_project");
    if (result.kind === "preview_project") {
      expect(result.project.projectId).toBe(projectId);
    }
  });

  it("rejects legacy, malformed, nested, and reserved hosts", async () => {
    for (const host of [
      `p-${payload}.vibeeasy.dev`,
      `prj-${payload}.vibeeasy.dev`,
      `prj_${payload}.preview.vibeeasy.dev`,
      `project-${payload}.preview.vibeeasy.dev`,
      "random.preview.vibeeasy.dev",
      `prj-${payload}.sandbox-dev.vibeeasy.dev`,
      `prj-${payload}.sandbox-dev.vibeeasy.workers.dev`,
      `prj-${payload}extra.vibeeasy.dev`,
      "prj-short.vibeeasy.dev",
      "random.vibeeasy.dev",
      "auth-dev.vibeeasy.dev",
      "apps.vibeeasy.dev",
      "www.vibeeasy.dev",
      `sub.${previewHost}`,
      `prj-${payload}.other.dev`,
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

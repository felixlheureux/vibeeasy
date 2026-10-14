import { formatProjectId, newUuidV7 } from "@vibeeasy/contracts";
import { describe, expect, it, vi } from "vitest";
import retiredIngress from "../../preview/src/index.js";
import app from "./index.js";
import { classifyRequestHost, isControlPlaneHost } from "./routing.js";

const projectId = formatProjectId(newUuidV7());
const oldHosts = [
  `prj-${projectId.slice(4)}.preview.vibeeasy.dev`,
  `project-${projectId.slice(4)}.sandbox.vibeeasy.dev`,
  `prj-${formatProjectId(newUuidV7()).slice(4)}.preview.vibeeasy.dev`,
  `p-${projectId.slice(4)}.vibeeasy.dev`,
  `prj_${projectId.slice(4)}.preview.vibeeasy.dev`,
  `sub.prj-${projectId.slice(4)}.preview.vibeeasy.dev`,
  `prj-${projectId.slice(4)}.preview.vibeeasy.dev.`,
  `prj-${projectId.slice(4)}extra.preview.vibeeasy.dev`,
  "prj-short.preview.vibeeasy.dev",
  "prj-00000000000000000000000000.preview.vibeeasy.dev",
  "preview.vibeeasy.dev",
  "sandbox-dev.vibeeasy.dev",
  `prj-${projectId.slice(4)}.apps.vibeeasy.dev`,
  "auth-dev.vibeeasy.dev",
  "dash.vibeeasy.dev",
  "foreign.invalid",
];
function environment() {
  const access = vi.fn(() => {
    throw Error("Unknown host accessed provider");
  });
  return {
    access,
    env: {
      PLATFORM_URL: "https://api-dev.vibeeasy.dev",
      MCP_RESOURCE_URL: "https://api-dev.vibeeasy.dev/mcp",
      VIBEEASY_ENVIRONMENT: "development",
      AUTH: { fetch: access },
      PROJECT_SANDBOX: { getByName: access },
      PROJECT_COORDINATOR: { getByName: access },
    },
  };
}

describe("control-plane host routing after preview retirement", () => {
  it("accepts only trusted configured API coordinates and local-only loopback", () => {
    const { env } = environment();
    expect(
      classifyRequestHost(new URL(`${env.PLATFORM_URL}/health`), env as never),
    ).toEqual({ kind: "control_plane" });
    for (const host of [
      ...oldHosts,
      "api-dev.vibeeasy.dev.",
      "sub.api-dev.vibeeasy.dev",
      "api-dev.vibeeasy.dev.foreign.invalid",
      "localhost",
      "127.0.0.1",
    ])
      expect(
        classifyRequestHost(new URL(`https://${host}/health`), env as never),
      ).toEqual({ kind: "unknown" });
    for (const host of ["localhost", "127.0.0.1"])
      expect(
        isControlPlaneHost(host, {
          ...env,
          VIBEEASY_ENVIRONMENT: "local",
        } as never),
      ).toBe(true);
  });
  it.each(oldHosts)(
    "rejects old/foreign %s requests and upgrades before provider access",
    async (host) => {
      const { env, access } = environment();
      for (const path of [
        "/",
        "/s/v2.old-token/",
        "/?ve_token=old",
        "/health",
        "/ready",
        "/mcp",
        `/v1/projects/${projectId}/workspace`,
        "/@vite/client",
      ]) {
        for (const upgrade of [false, true]) {
          const headers: Record<string, string> = {
            Cookie: "__Host-ve_preview=old; better-auth.session_token=old",
            Authorization: "Bearer old",
            "x-forwarded-host": "api-dev.vibeeasy.dev",
            "x-original-host": "api-dev.vibeeasy.dev",
            Forwarded: "host=api-dev.vibeeasy.dev",
            "cf-container-target-port": "5174",
          };
          if (upgrade) {
            headers.Upgrade = "websocket";
            headers.Connection = "Upgrade";
          }
          const response = await app.request(
            `https://${host}${path}`,
            { headers },
            env as never,
          );
          expect(response.status).toBe(404);
          expect(response.headers.get("Location")).toBeNull();
          expect(response.headers.get("Set-Cookie")).toBeNull();
        }
      }
      expect(access).not.toHaveBeenCalled();
    },
  );
  it("keeps the configured API health route and normal absence of bootstrap paths", async () => {
    const { env, access } = environment();
    expect(
      (await app.request(`${env.PLATFORM_URL}/health`, {}, env as never))
        .status,
    ).toBe(200);
    expect(
      (await app.request(`${env.PLATFORM_URL}/s/old-token/`, {}, env as never))
        .status,
    ).toBe(404);
    expect(access).not.toHaveBeenCalled();
  });
  it("retires the ingress deployment's forwarding before its deletion in 511", async () => {
    for (const host of oldHosts) {
      const response = retiredIngress.fetch(
        new Request(`https://${host}/s/old-token`, {
          headers: { Upgrade: "websocket" },
        }),
      );
      expect(response.status).toBe(404);
    }
  });
});

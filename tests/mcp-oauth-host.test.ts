import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  acceptOAuthHost,
  assertChallenge,
  assertStore,
  DEVELOPMENT_MCP_URL,
  type InspectorCall,
  inspectorEnvironment,
  inspectorError,
  projectCount,
  runHostProcess,
  toolCount,
} from "../scripts/mcp-oauth-host.js";

const tools = {
  result: {
    tools: ["projects.list", "projects.search", "projects.inspect"].map(
      (name) => ({ name }),
    ),
  },
};
const projects = {
  result: { structuredContent: { projects: [], has_more: false } },
};
const ok = (value: unknown) => ({
  code: 0,
  stdout: JSON.stringify(value),
  stderr: "",
});
const challenge = {
  code: 3,
  stdout: "",
  stderr:
    'https://auth.example/?code=secret\n{"error":{"code":"auth_required","message":"secret"}}\n',
};

it("isolates OAuth, secret store and installed-client settings from ambient credentials", () => {
  const env = inspectorEnvironment("/tmp/owned", "owned-key", {
    PATH: "/bin",
    HOME: "/home/developer",
    MCP_INSPECTOR_OAUTH_STATE_PATH: "/private/normal-auth",
    MCP_INSPECTOR_SECRET_FILE: "/private/normal-secret",
    MCP_INSPECTOR_SECRET_KEY_FILE: "/private/key",
    MCP_CLIENT_CONFIG_PATH: "/private/client",
    MCP_CATALOG_PATH: "/private/catalog",
    DEBUG: "1",
    NODE_OPTIONS: "injected",
    DATABASE_URL: "secret",
  });
  expect(env.MCP_STORAGE_DIR).toBe("/tmp/owned");
  expect(env.MCP_INSPECTOR_OAUTH_STATE_PATH).toBe("/tmp/owned/oauth.json");
  expect(env.MCP_INSPECTOR_SECRET_FILE).toBe("/tmp/owned/secrets.json");
  expect(env.MCP_INSPECTOR_SECRET_STORE).toBe("file");
  expect(env.MCP_CLIENT_CONFIG_PATH).toBe("/tmp/owned/client.json");
  expect(env.MCP_INSPECTOR_SECRET_KEY_FILE).toBeUndefined();
  expect(env.MCP_INSPECTOR_SECRET_KEY).toBe("owned-key");
  expect(env.DEBUG).toBeUndefined();
  expect(env.NODE_OPTIONS).toBeUndefined();
  expect(env.DATABASE_URL).toBeUndefined();
  expect(env.HOME).toBe("/home/developer");
});

it("rejects unauthenticated success, unrelated failures and leaked diagnostic categories", () => {
  expect(() => assertChallenge(challenge)).not.toThrow();
  expect(() => assertChallenge(ok(tools))).toThrow(
    "Empty-store challenge failed",
  );
  expect(() => assertChallenge({ ...challenge, code: 4 })).toThrow();
  expect(
    inspectorError({
      ...challenge,
      stderr: '{"error":{"code":"signed-secret-url"}}',
    }),
  ).toBe("inspector_failure");
  expect(() =>
    assertStore(
      { oauthStatePath: "/private/normal-auth", storedServerUrls: [] },
      "/tmp/owned",
      false,
    ),
  ).toThrow("isolation");
  expect(() =>
    assertStore(
      {
        oauthStatePath: "/tmp/owned/oauth.json",
        storedServerUrls: ["https://other.example"],
      },
      "/tmp/owned",
      true,
    ),
  ).toThrow("isolation");
});

it("requires canonical structured Projects and expected discovery instead of prose or tool errors", () => {
  expect(toolCount(tools)).toBe(3);
  expect(projectCount(projects)).toBe(0);
  expect(() =>
    projectCount({ result: { ...projects.result, isError: true } }),
  ).toThrow();
  expect(() =>
    projectCount({ result: { content: [{ type: "text", text: "success" }] } }),
  ).toThrow();
  expect(() => toolCount({ result: { tools: [{ name: "other" }] } })).toThrow();
});

describe("reference host flow ownership", () => {
  for (const failure of [
    undefined,
    "interactive",
    "reuse",
    "interrupt",
    "issuer-listing",
    "missing-oauth-completion",
  ] as const) {
    it(`cleans only owned storage after ${failure ?? "success"} and preserves phase ordering`, async () => {
      const controller = new AbortController();
      const reports: string[] = [];
      const methods: string[] = [];
      let root = "";
      let authorized = false;
      const call: InspectorCall = async (args, env, signal, interactive) => {
        root = env.MCP_STORAGE_DIR ?? "";
        expect(existsSync(root)).toBe(true);
        expect(env.MCP_INSPECTOR_OAUTH_STATE_PATH).toBe(
          join(root, "oauth.json"),
        );
        expect(signal).toBe(controller.signal);
        expect(args).not.toContain("--header");
        if (args.includes("--list-stored-auth")) {
          methods.push(authorized ? "store-authorized" : "store-empty");
          return ok({
            oauthStatePath: join(root, "oauth.json"),
            storedServerUrls:
              authorized && failure !== "issuer-listing"
                ? [DEVELOPMENT_MCP_URL]
                : [],
          });
        }
        if (interactive) {
          methods.push("interactive");
          if (failure === "interactive") return { ...challenge, code: 1 };
          if (failure === "interrupt") {
            controller.abort();
            throw new Error("Inspector run interrupted");
          }
          authorized = true;
          if (failure === "missing-oauth-completion") return ok(tools);
          return { ...ok(tools), stderr: "Authorization complete.\n" };
        }
        expect(args).toContain("--stored-auth-only");
        if (!authorized) {
          methods.push("challenge");
          return challenge;
        }
        const method = args[args.indexOf("--method") + 1] ?? "";
        methods.push(method);
        if (failure === "reuse") return challenge;
        if (failure === "issuer-listing" && args.includes("--use-stored-auth"))
          return {
            ...challenge,
            stderr: '{"error":{"code":"no_stored_token"}}',
          };
        return ok(
          method === "initialize"
            ? { result: { protocolVersion: "2026-07-28" } }
            : method === "tools/list"
              ? tools
              : projects,
        );
      };
      const run = acceptOAuthHost(
        controller.signal,
        (message) => reports.push(message),
        call,
      );
      if (failure) {
        await expect(run).rejects.toThrow(
          failure === "issuer-listing"
            ? "issuer-scoped auth listing/reuse compatibility gap"
            : undefined,
        );
        if (failure === "issuer-listing") {
          expect(methods).toContain("initialize");
          expect(
            methods.filter((method) => method === "tools/call"),
          ).toHaveLength(2);
        }
      } else {
        await run;
        expect(methods).toEqual([
          "store-empty",
          "challenge",
          "store-empty",
          "interactive",
          "store-authorized",
          "initialize",
          "tools/list",
          "tools/call",
          "tools/call",
        ]);
      }
      expect(existsSync(root)).toBe(false);
      expect(reports.at(-1)).toBe("Owned temporary OAuth/secret store removed");
      expect(reports.join("\n")).not.toContain("code=secret");
    });
  }
});

it("bounds actual child output before collection and terminates a noisy child", async () => {
  await expect(
    runHostProcess(
      process.execPath,
      [
        "-e",
        'process.stdout.write("x".repeat(8192)); setInterval(() => {}, 1000)',
      ],
      {},
      new AbortController().signal,
      { timeoutMs: 2000, outputBytes: 1024, shutdownTimeoutMs: 50 },
    ),
  ).rejects.toThrow("output budget exceeded");
});

it("terminates an actual child at the deadline and on cancellation", async () => {
  const command = [
    "-e",
    'process.on("SIGTERM", () => {}); setInterval(() => {}, 1000)',
  ];
  await expect(
    runHostProcess(
      process.execPath,
      command,
      {},
      new AbortController().signal,
      { timeoutMs: 200, outputBytes: 1024, shutdownTimeoutMs: 50 },
    ),
  ).rejects.toThrow("deadline exceeded");
  await expect(
    runHostProcess(process.execPath, command, {}, AbortSignal.timeout(200), {
      timeoutMs: 2000,
      outputBytes: 1024,
      shutdownTimeoutMs: 50,
    }),
  ).rejects.toThrow("interrupted");
});

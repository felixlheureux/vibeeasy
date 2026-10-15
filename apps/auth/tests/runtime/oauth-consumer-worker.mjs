// Test-only consumer drives the actual resource server, transport and SDK sinks.
import { handleMcp } from "../../../platform/src/mcp/resource-server.ts";
import { Telemetry } from "../../../platform/src/observability.ts";
import { platformDefectCapture } from "../../../platform/src/sentry.ts";
export default {
  async fetch(request, env) {
    const mode = new URL(request.url).pathname.slice(1);
    const records = [],
      pending = [];
    const lifetime = { waitUntil: (work) => pending.push(work) };
    const record = (event) => records.push(event);
    const telemetry = new Telemetry(
      {
        service: "platform",
        environment: "test",
        release: "469-rpc",
        trace_id: crypto.randomUUID(),
      },
      {},
      { log: record, warn: record, error: record },
      undefined,
      platformDefectCapture(env, lifetime),
    );
    if (mode === "metadata") {
      const response = await env.AUTH.fetch(
        new Request(`${env.BETTER_AUTH_URL}/oauth/token`, {
          method: "POST",
          headers: { Cookie: "COOKIE_CANARY" },
          body: new URLSearchParams({
            grant_type: "authorization_code",
            client_id:
              "https://metadata.example.com/unavailable.json?token=URL_CANARY",
            code: "CODE_CANARY",
          }),
        }),
      );
      return Response.json({
        status: response.status,
        headers: [...response.headers],
        body: await response.text(),
        records,
      });
    }
    const token =
      mode === "quiet"
        ? "ordinary-invalid-token"
        : "user:grant:opaque-token-canary";
    const AUTH =
      mode === "transport"
        ? {
            async validateToken() {
              throw Object.assign(
                new TypeError(`Auth binding transport interrupted ${token}`, {
                  cause: new Error("Distinct caller connection cause"),
                }),
                { code: "EPIPE" },
              );
            },
          }
        : mode === "unconfigured"
          ? env.AUTH_UNCONFIGURED
          : env.AUTH;
    const response = await handleMcp(
      new Request(env.MCP_RESOURCE_URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      }),
      { ...env, AUTH, AUTH_ISSUER_URL: env.BETTER_AUTH_URL },
      telemetry,
      lifetime,
    );
    await Promise.all(pending);
    return Response.json({
      status: response.status,
      headers: [...response.headers],
      body: await response.text(),
      records,
    });
  },
};

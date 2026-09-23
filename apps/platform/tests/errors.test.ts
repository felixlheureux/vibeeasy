import { describe, expect, it } from "vitest";
import {
  mcpToolError,
  normalizeError,
  restError,
  VibeEasyError,
} from "../src/errors.js";

describe("error adapters", () => {
  it("preserves code and retry across REST and MCP", async () => {
    const error = new VibeEasyError("app.provisioning");
    const rest = await restError(error, "req_public").json();
    const mcp = JSON.parse(mcpToolError(error).content[0]?.text ?? "null");
    expect(rest).toMatchObject({
      code: mcp.code,
      retry: mcp.retry,
      error_id: "req_public",
    });
    expect(rest).toMatchObject({
      status: 409,
      title: mcp.title,
      detail: mcp.detail,
    });
  });

  it("hides unknown causes and provider payloads", async () => {
    const secret = "super-secret-provider-token";
    const unknown = await restError(new Error(secret)).text();
    expect(unknown).toContain("internal.unexpected");
    expect(unknown).not.toContain(secret);
    const limited = mcpToolError({ status: 429, body: secret }).content[0]
      ?.text;
    expect(limited).toContain("provider.rate_limited");
    expect(limited).not.toContain(secret);
  });

  it("distinguishes unknown execution outcome from known failure", () => {
    const unknown = normalizeError(
      new VibeEasyError("execution.outcome_unknown"),
    );
    const failed = normalizeError(new VibeEasyError("execution.failed"));
    expect(unknown.code).not.toBe(failed.code);
    expect(unknown.definition.retry).toBe("inspect_first");
  });
});

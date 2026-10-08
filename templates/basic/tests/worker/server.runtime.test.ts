import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import app from "../../src/server";

describe("Basic Worker", () => {
  it("serves exact production health without a DB binding", async () => {
    const response = await app.request("https://basic.test/health");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(await response.json()).toEqual({ status: "ok" });
    expect("DB" in env).toBe(false);
  });
  it.each([
    ["100", "celsius", 212, "fahrenheit"],
    ["32", "fahrenheit", 0, "celsius"],
  ])("converts %s %s", async (value, from, converted, unit) => {
    const response = await app.request(
      `https://basic.test/api/convert?value=${value}&from=${from}`,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ value: converted, unit });
  });
  it.each([
    "",
    "value=&from=celsius",
    "value=oops&from=celsius",
    "value=Infinity&from=celsius",
    "value=1000001&from=celsius",
    "value=0&from=kelvin",
    "value=0&from=celsius&extra=1",
    `value=${"1".repeat(33)}&from=celsius`,
  ])("rejects invalid query %s", async (query) => {
    const response = await app.request(
      `https://basic.test/api/convert?${query}`,
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "invalid_input" });
  });
  it("does not turn missing APIs into an HTML fallback", async () => {
    const response = await app.request("https://basic.test/api/missing");
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "not_found" });
  });
});

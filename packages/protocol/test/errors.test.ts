import { describe, expect, it } from "vitest";
import { errors } from "../src/errors.js";

describe("public error registry", () => {
  it("has one complete definition per code", () => {
    const codes = Object.keys(errors);
    expect(new Set(codes).size).toBe(codes.length);
    for (const [code, definition] of Object.entries(errors)) {
      expect(code).toMatch(/^[a-z]+\.[a-z_]+$/);
      expect(definition.title).toBeTruthy();
      expect(definition.detail).toBeTruthy();
      expect([
        "never",
        "safe",
        "backoff",
        "inspect_first",
        "after_user_action",
      ]).toContain(definition.retry);
      expect(["expected", "reportable"]).toContain(definition.reporting);
      expect(definition.status).toBeGreaterThanOrEqual(400);
      expect(definition.status).toBeLessThan(600);
    }
  });
});

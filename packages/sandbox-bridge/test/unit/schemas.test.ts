import { describe, it, expect } from "vitest";
import {
  EnsureRequestSchema,
  HydrateRequestSchema,
  ExecRequestSchema,
  CheckpointRequestSchema,
} from "../../src/http/schemas.js";

describe("HTTP API schemas", () => {
  it("validates EnsureRequestSchema with mandatory repository_full_name and branch", () => {
    const parsed = EnsureRequestSchema.parse({
      repository_full_name: "vibeeasy/app-123",
      branch: "vibeeasy/dev",
    });
    expect(parsed.branch).toBe("vibeeasy/dev");
    expect(parsed.repository_full_name).toBe("vibeeasy/app-123");

    // Missing branch must fail validation (no defaults at bridge boundary)
    expect(() => EnsureRequestSchema.parse({ repository_full_name: "org/repo" })).toThrow();
  });

  it("validates HydrateRequestSchema", () => {
    const parsed = HydrateRequestSchema.parse({
      repository_full_name: "vibeeasy/app-123",
      branch: "vibeeasy/dev",
    });
    expect(parsed.repository_full_name).toBe("vibeeasy/app-123");
    expect(parsed.branch).toBe("vibeeasy/dev");
  });

  it("validates ExecRequestSchema with argv", () => {
    const parsed = ExecRequestSchema.parse({
      argv: ["pnpm", "test", "--runInBand"],
      cwd: "/workspace/app",
      timeout_ms: 10000,
    });
    expect(parsed.argv).toEqual(["pnpm", "test", "--runInBand"]);
    expect(parsed.cwd).toBe("/workspace/app");
    expect(parsed.timeout_ms).toBe(10000);

    // Empty argv must fail validation
    expect(() => ExecRequestSchema.parse({ argv: [] })).toThrow();
  });

  it("validates CheckpointRequestSchema", () => {
    const parsed = CheckpointRequestSchema.parse({
      message: "Add auth middleware",
    });
    expect(parsed.message).toBe("Add auth middleware");
  });
});

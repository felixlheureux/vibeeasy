import { describe, it, expect } from "vitest";
import {
  EnsureRequestSchema,
  HydrateRequestSchema,
  ExecRequestSchema,
  CheckpointRequestSchema,
} from "../../src/http/schemas.js";

describe("HTTP API schemas", () => {
  it("validates EnsureRequestSchema with mandatory repository and branch", () => {
    const parsed = EnsureRequestSchema.parse({
      repository: "https://github.com/vibeeasy/app-123.git",
      branch: "vibeeasy/dev",
    });
    expect(parsed.branch).toBe("vibeeasy/dev");
    expect(parsed.repository).toBe("https://github.com/vibeeasy/app-123.git");

    // Missing branch must fail validation (no defaults at bridge boundary)
    expect(() => EnsureRequestSchema.parse({ repository: "https://github.com/org/repo.git" })).toThrow();
  });

  it("validates HydrateRequestSchema", () => {
    const parsed = HydrateRequestSchema.parse({
      repository: "https://github.com/vibeeasy/app-123.git",
      branch: "vibeeasy/dev",
    });
    expect(parsed.repository).toBe("https://github.com/vibeeasy/app-123.git");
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

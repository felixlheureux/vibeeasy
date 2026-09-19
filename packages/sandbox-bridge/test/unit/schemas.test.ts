import { describe, it, expect } from "vitest";
import {
  EnsureRequestSchema,
  ExecRequestSchema,
  CheckpointRequestSchema,
} from "../../src/http/schemas.js";

describe("HTTP API schemas", () => {
  it("validates EnsureRequestSchema with default branch", () => {
    const parsed = EnsureRequestSchema.parse({
      repository: "https://github.com/org/repo.git",
    });
    expect(parsed.branch).toBe("vibeeasy/dev");
    expect(parsed.repository).toBe("https://github.com/org/repo.git");
  });

  it("validates ExecRequestSchema", () => {
    const parsed = ExecRequestSchema.parse({
      command: "pnpm test",
      args: ["--run"],
      timeout_ms: 10000,
    });
    expect(parsed.command).toBe("pnpm test");
    expect(parsed.args).toEqual(["--run"]);
  });

  it("validates CheckpointRequestSchema", () => {
    const parsed = CheckpointRequestSchema.parse({
      message: "Add auth middleware",
    });
    expect(parsed.message).toBe("Add auth middleware");
    expect(parsed.branch).toBe("vibeeasy/dev");
  });
});

import { describe, expect, it } from "vitest";
import { VibeEasyError } from "../src/errors.js";
import { OperationDeadline } from "../src/sandbox/deadlines.js";

describe("OperationDeadline and timeout derivation", () => {
  it("calculates remaining time and respects suboperation cap", () => {
    const now = Date.now();
    const deadline = new OperationDeadline(60_000, now);

    // Remaining should be approximately 60_000
    const rem = deadline.remainingMs();
    expect(rem).toBeGreaterThan(50_000);
    expect(rem).toBeLessThanOrEqual(60_000);

    // Capped at 10_000 should return <= 10_000
    const capped = deadline.remainingMs(10_000);
    expect(capped).toBeLessThanOrEqual(10_000);
    expect(capped).toBeGreaterThan(9_000);
  });

  it("throws execution.outcome_unknown when deadline is expired", () => {
    const past = Date.now() - 5_000;
    const deadline = OperationDeadline.fromDeadline(past);

    expect(deadline.isExpired()).toBe(true);
    try {
      deadline.remainingMs();
      expect.fail("Should have thrown");
    } catch (err) {
      expect(err).toBeInstanceOf(VibeEasyError);
      expect((err as VibeEasyError).code).toBe("execution.outcome_unknown");
    }
  });

  it("enforces headroom check fail-closed", () => {
    const nearFuture = Date.now() + 500;
    const deadline = OperationDeadline.fromDeadline(nearFuture);

    expect(deadline.hasTimeFor(1_000)).toBe(false);
    try {
      deadline.ensureHeadroom(1_000);
      expect.fail("Should have thrown");
    } catch (err) {
      expect(err).toBeInstanceOf(VibeEasyError);
      expect((err as VibeEasyError).code).toBe("execution.outcome_unknown");
    }

    expect(deadline.hasTimeFor(100)).toBe(true);
    expect(() => deadline.ensureHeadroom(100)).not.toThrow();
  });
});

import { describe, expect, it, vi } from "vitest";
import { DEV_SERVER_ARGV, PROJECT_DIR, quiesceDevServer } from "./processes.js";

const running = {
  id: "dev-1",
  pid: 100,
  state: "running",
  cwd: PROJECT_DIR,
  command: [...DEV_SERVER_ARGV],
};
describe("checkpoint DB quiescence", () => {
  it("uses verified group shutdown and then re-observes the role", async () => {
    const inspectRole = vi
      .fn()
      .mockResolvedValueOnce(running)
      .mockResolvedValue(null);
    const stopRole = vi.fn(async () => true);
    expect(await quiesceDevServer({ inspectRole, stopRole } as never)).toBe(
      true,
    );
    expect(stopRole).toHaveBeenCalledWith(
      "dev",
      expect.any(Number),
      running.id,
    );
    expect(inspectRole).toHaveBeenCalledTimes(2);
  });
  it("does not start cold compute to inspect a stopped server", async () => {
    const stopRole = vi.fn();
    expect(
      await quiesceDevServer({
        inspectRole: async () => null,
        stopRole,
      } as never),
    ).toBe(false);
    expect(stopRole).not.toHaveBeenCalled();
  });
  it.each([true, false])(
    "fails closed for unknown shutdown or a surviving role: %s",
    async (rejectStop) => {
      await expect(
        quiesceDevServer({
          inspectRole: async () => running,
          stopRole: async () => {
            if (rejectStop) throw new Error("group survived");
            return true;
          },
        } as never),
      ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
    },
  );
});

import { describe, expect, it, vi } from "vitest";
import { supervisorAlive } from "../../sandbox-native/process-identity.mjs";

const script = "/opt/vibeeasy-runtime/process-supervisor.mjs";
const record = {
  supervisorPid: 41,
  supervisorBirth: "100",
  token: "token",
  generation: "generation",
  role: "dev",
  argv: ["pnpm", "dev"],
  cwd: "/workspace/project",
};
const live = { birth: "100", state: "S" };
const args = `node\0${script}\0role-run\0${JSON.stringify(record)}\0`;

describe("native supervisor identity across process exit", () => {
  it("recognizes matching live identity", () => {
    expect(
      supervisorAlive(
        record,
        () => live,
        () => args,
        script,
      ),
    ).toBe(true);
  });
  it.each([null, { birth: "100", state: "Z" }])(
    "settles a process that disappears during command-line inspection: %j",
    (exited) => {
      const readStat = vi
        .fn()
        .mockReturnValueOnce(live)
        .mockReturnValue(exited);
      expect(
        supervisorAlive(
          record,
          readStat,
          () => {
            throw Error("ENOENT");
          },
          script,
        ),
      ).toBe(false);
    },
  );
  it("settles an empty command line only after matching zombie evidence", () => {
    const readStat = vi
      .fn()
      .mockReturnValueOnce(live)
      .mockReturnValue({ ...live, state: "Z" });
    expect(supervisorAlive(record, readStat, () => "", script)).toBe(false);
  });
  it("settles exit after a successfully read command line", () => {
    const readStat = vi.fn().mockReturnValueOnce(live).mockReturnValue(null);
    expect(supervisorAlive(record, readStat, () => args, script)).toBe(false);
  });
  it.each(["", args.replace("token", "other-token")])(
    "rejects uncertain command-line identity while still alive",
    (commandLine) => {
      expect(() =>
        supervisorAlive(
          record,
          () => live,
          () => commandLine,
          script,
        ),
      ).toThrow("role_supervisor_command_unknown");
    },
  );
  it("rejects PID reuse even when the replacement is a zombie", () => {
    const readStat = vi
      .fn()
      .mockReturnValueOnce(live)
      .mockReturnValue({ birth: "101", state: "Z" });
    expect(() => supervisorAlive(record, readStat, () => "", script)).toThrow(
      "role_supervisor_birth_unknown",
    );
  });
  it("retains an unknown observation failure", () => {
    expect(() =>
      supervisorAlive(
        record,
        () => {
          throw Error("EIO");
        },
        () => args,
        script,
      ),
    ).toThrow("EIO");
  });
  it("classifies initial supervisor PID reuse without reading replacement arguments", () => {
    const readCommandLine = vi.fn(() => args);
    expect(() =>
      supervisorAlive(
        record,
        () => ({ birth: "101", state: "S" }),
        readCommandLine,
        script,
      ),
    ).toThrow("role_supervisor_birth_unknown");
    expect(readCommandLine).not.toHaveBeenCalled();
  });
  it("classifies reuse after a successful command read", () => {
    const readStat = vi
      .fn()
      .mockReturnValueOnce(live)
      .mockReturnValue({ birth: "101", state: "S" });
    expect(() => supervisorAlive(record, readStat, () => args, script)).toThrow(
      "role_supervisor_birth_unknown",
    );
  });
});

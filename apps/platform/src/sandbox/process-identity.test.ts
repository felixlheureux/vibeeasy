import { describe, expect, it, vi } from "vitest";
import { supervisorAlive } from "../../sandbox-native/process-identity.mjs";

const record = {
  supervisorPid: 42,
  supervisorBirth: "123",
  token: "token",
  generation: "generation",
  role: "dev",
};
const alive = () => ({ birth: "123", state: "S" });

it("retains a parse cause under the exact command identity category", () => {
  const error = (() => {
    try {
      supervisorAlive(
        record,
        alive,
        () => "node\0/script\0role-run\0{secret}\0",
        "/script",
      );
    } catch (cause) {
      return cause;
    }
  })();
  expect(error).toMatchObject({
    message: "role_supervisor_command_unknown",
    code: "SYNTAX",
  });
  expect((error as Error).cause).toBeInstanceOf(SyntaxError);
  expect((error as Error).message).not.toContain("secret");
});

it("distinguishes an unreadable /proc stat from an exited supervisor", () => {
  const readFailure = Object.assign(new Error("private /proc bytes"), {
    code: "EACCES",
  });
  expect(() =>
    supervisorAlive(
      record,
      () => {
        throw readFailure;
      },
      () => "",
      "/script",
    ),
  ).toThrow("role_supervisor_stat_unknown");
  try {
    supervisorAlive(
      record,
      () => {
        throw readFailure;
      },
      () => "",
      "/script",
    );
  } catch (error) {
    expect(error).toMatchObject({ code: "EACCES", cause: readFailure });
  }
  expect(
    supervisorAlive(
      record,
      () => null,
      () => {
        throw Error("unexpected read");
      },
      "/script",
    ),
  ).toBe(false);
});

it("refuses a changed birth identity before command inspection", () => {
  expect(() =>
    supervisorAlive(
      record,
      () => ({ birth: "124", state: "S" }),
      () => {
        throw Error("unexpected read");
      },
      "/script",
    ),
  ).toThrow("role_supervisor_birth_unknown");
});

const script = "/opt/vibeeasy-runtime/process-supervisor.mjs";
const fullRecord = {
  ...record,
  supervisorPid: 41,
  supervisorBirth: "100",
  argv: ["pnpm", "dev"],
  cwd: "/workspace/project",
};
const live = { birth: "100", state: "S" };
const args = `node\0${script}\0role-run\0${JSON.stringify(fullRecord)}\0`;

describe("native supervisor identity across process exit", () => {
  it("recognizes matching live identity", () => {
    expect(
      supervisorAlive(
        fullRecord,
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
          fullRecord,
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
    expect(supervisorAlive(fullRecord, readStat, () => "", script)).toBe(false);
  });
  it("settles exit after a successfully read command line", () => {
    const readStat = vi.fn().mockReturnValueOnce(live).mockReturnValue(null);
    expect(supervisorAlive(fullRecord, readStat, () => args, script)).toBe(
      false,
    );
  });
  it.each(["", args.replace("token", "other-token")])(
    "rejects uncertain command-line identity while still alive",
    (commandLine) => {
      expect(() =>
        supervisorAlive(
          fullRecord,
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
    expect(() =>
      supervisorAlive(fullRecord, readStat, () => "", script),
    ).toThrow("role_supervisor_birth_unknown");
  });
  it("retains an unknown observation failure as a category and cause", () => {
    const failure = new Error("EIO");
    try {
      supervisorAlive(
        fullRecord,
        () => {
          throw failure;
        },
        () => args,
        script,
      );
      throw Error("Expected identity failure");
    } catch (error) {
      expect(error).toMatchObject({
        message: "role_supervisor_stat_unknown",
        cause: failure,
      });
    }
  });
  it("classifies initial supervisor PID reuse without reading replacement arguments", () => {
    const readCommandLine = vi.fn(() => args);
    expect(() =>
      supervisorAlive(
        fullRecord,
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
    expect(() =>
      supervisorAlive(fullRecord, readStat, () => args, script),
    ).toThrow("role_supervisor_birth_unknown");
  });
});

import { describe, expect, it } from "vitest";
import {
  guestInput,
  type NativeMode,
  nativeInput,
} from "../../sandbox-native/native-types.mts";

const guest = {
  argv: ["node", "script.mjs"],
  cwd: "/workspace/project",
  env: { PATH: "/bin" },
};
const command = {
  token: "command",
  generation: "generation",
  projectId: "project",
  ownerToken: "owner",
  effectId: "effect",
  deadlineMs: 123,
  maxOutputBytes: 4096,
};
const role = { role: "dev", generation: "generation" };
const launch = {
  ...role,
  ...guest,
  token: "role-token",
  deadlineMs: 123,
  roleDeadlineMs: null,
  cleanupMs: 0,
  maxOutputBytes: 4096,
};
const cases: [NativeMode, object, string][] = [
  ["foreground", { ...command, ...guest, cleanupMs: 0 }, "argv"],
  ["command-init", { ...command, ...guest, cleanupMs: 0 }, "argv"],
  ["command-inspect", command, "projectId"],
  ["command-wait", command, "ownerToken"],
  ["command-cancel", command, "effectId"],
  ["start", launch, "roleDeadlineMs"],
  ["locked-start", launch, "cleanupMs"],
  ["role-run", launch, "env"],
  ["stop", { ...role, deadlineMs: 123 }, "deadlineMs"],
  ["locked-stop", { ...role, deadlineMs: 123 }, "generation"],
  ["inspect", { ...role, deadlineMs: 123 }, "role"],
  ["logs", { ...role, maxOutputBytes: 4096 }, "maxOutputBytes"],
  ["generation", { token: "generation" }, "token"],
];

describe("image-owned native input schemas", () => {
  it.each(cases)(
    "accepts %s without filler and rejects a missing required field",
    (mode, value, required) => {
      const parsed = nativeInput(mode, value);
      expect(parsed.mode).toBe(mode);
      expect(parsed).not.toHaveProperty("fabricated");
      if (
        mode === "generation" ||
        mode === "logs" ||
        mode === "stop" ||
        mode === "inspect"
      )
        expect(parsed).not.toHaveProperty("cleanupMs");
      const omitted = { ...value } as Record<string, unknown>;
      delete omitted[required];
      expect(() => nativeInput(mode, omitted)).toThrow("native_input_invalid");
    },
  );

  it("retains null, optional, integer and safe error boundaries", () => {
    expect(nativeInput("start", launch)).toHaveProperty("roleDeadlineMs", null);
    expect(
      nativeInput("command-wait", { ...command, waitUntilMs: 0 }),
    ).toHaveProperty("waitUntilMs", 0);
    expect(nativeInput("command-wait", command)).not.toHaveProperty(
      "waitUntilMs",
    );
    expect(() =>
      nativeInput("start", { ...launch, roleDeadlineMs: undefined }),
    ).toThrow("native_input_invalid");
    expect(() =>
      nativeInput("foreground", {
        ...command,
        ...guest,
        cleanupMs: 0,
        maxOutputBytes: 0,
      }),
    ).toThrow("native_input_invalid");
    expect(() =>
      nativeInput("command-inspect", { ...command, maxOutputBytes: 0 }),
    ).not.toThrow();
    expect(() =>
      nativeInput("command-wait", { ...command, waitUntilMs: 1.5 }),
    ).toThrow("native_input_invalid");
    expect(() =>
      nativeInput("logs", {
        ...role,
        maxOutputBytes: Number.MAX_SAFE_INTEGER + 1,
      }),
    ).toThrow("native_input_invalid");
    expect(() => nativeInput("bogus", { role: "dev" })).toThrow("invalid_mode");
    expect(() => nativeInput("bogus", { role: "forged" })).toThrow(
      "invalid_role",
    );
    expect(() => nativeInput("start", { ...launch, role: "forged" })).toThrow(
      "invalid_role",
    );
    expect(() => nativeInput("start", { ...launch, role: 5 })).toThrow(
      "native_input_invalid",
    );
  });

  it("rejects forged guest launch shape before spawn", () => {
    expect(guestInput(guest)).toEqual(guest);
    expect(() => guestInput({ ...guest, argv: [] })).toThrow(
      "guest_launch_input_invalid",
    );
    expect(() => guestInput({ ...guest, env: { PATH: 1 } })).toThrow(
      "guest_launch_input_invalid",
    );
  });
});

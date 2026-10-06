import { expect, it } from "vitest";
import { deploymentBuildRuntime } from "./build-composition.js";
import type { DeploymentBuildRuntime } from "./builder.js";
import { DeploymentPhaseFailure } from "./phase-failure.js";

it.each(["safe", "never", "unknown"] as const)(
  "restores a serialized build failure with %s outcome",
  async (outcome) => {
    const error = Object.assign(new Error("remote build failure"), {
      name: "VibeEasyError",
      code: "deployment.failed",
      outcome,
    });
    const runtime = deploymentBuildRuntime({
      build: async () => {
        throw error;
      },
      inspect: async () => ({ status: "unknown" }),
    });
    await expect(
      runtime.build({} as never, {} as never, 1),
    ).rejects.toMatchObject({
      constructor: DeploymentPhaseFailure,
      outcome,
      cause: error,
    });
  },
);

it.each([
  new Error("transport outcome unknown"),
  Object.assign(new Error("malformed outcome"), {
    name: "VibeEasyError",
    code: "deployment.failed",
    outcome: "retry",
  }),
  Object.assign(new Error("other error"), {
    name: "VibeEasyError",
    code: "internal.unexpected",
    outcome: "safe",
  }),
])(
  "preserves unrecognized RPC errors for inspect-first settlement",
  async (error) => {
    const runtime = deploymentBuildRuntime({
      build: async () => {
        throw error;
      },
      inspect: async () => ({ status: "unknown" }),
    } satisfies DeploymentBuildRuntime);
    await expect(runtime.build({} as never, {} as never, 1)).rejects.toBe(
      error,
    );
  },
);

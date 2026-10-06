import { VibeEasyError } from "../errors.js";

/** Only a phase adapter that has proved settlement may declare a safe failure. */
export class DeploymentPhaseFailure extends VibeEasyError {
  constructor(
    readonly outcome: "safe" | "never" | "unknown",
    cause: unknown,
  ) {
    super("deployment.failed", { cause });
  }
}

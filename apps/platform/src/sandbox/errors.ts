import { SandboxFileError, SandboxProtocolError } from "@cloudflare/sandbox";
import { VibeEasyError } from "../errors.js";

export type SandboxFailure = { kind: "outcome_unknown" } | { kind: "other" };

/** Native RPC rejection or a thrown string cannot prove non-execution. */
export function classifySandboxFailure(error: unknown): SandboxFailure {
  if (error instanceof VibeEasyError)
    return {
      kind:
        error.code === "workspace.outcome_unknown" ||
        error.code === "execution.outcome_unknown"
          ? "outcome_unknown"
          : "other",
    };
  if (SandboxFileError.is(error) || SandboxProtocolError.is(error))
    return { kind: "other" };
  return { kind: "outcome_unknown" };
}

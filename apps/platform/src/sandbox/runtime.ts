import { formatProjectId, parseProjectId } from "@vibeeasy/contracts";
import type { Env } from "../env.js";
import { enrichError } from "../errors.js";
import { ownershipLost, projectOperations } from "../ide/project-operation.js";
import {
  receiveNativeFailure,
  restoreNativeFailureContext,
} from "./native-error.js";
import {
  boundedBytes,
  type CommandInspection,
  commandInspectionSchema,
  type IdleRetirementOutcome,
  NATIVE_OPERATIONS,
} from "./native-io.js";
import type { ComputeDestruction } from "./project-sandbox.js";

export function assertInternalProjectId(projectId: string): void {
  try {
    if (parseProjectId(formatProjectId(projectId)) === projectId) return;
  } catch {
    // Normalize malformed/noncanonical internal selectors at this boundary.
  }
  throw new TypeError("Invalid internal Project ID");
}

/** Resolve per operation, including after an RPC failure. Never cache stubs. */
export function getProjectSandbox(env: Env, projectId: string) {
  if (!env.PROJECT_SANDBOX)
    throw new Error("PROJECT_SANDBOX binding is missing");
  assertInternalProjectId(projectId);
  const stub = env.PROJECT_SANDBOX.getByName(projectId);
  // Capture A's operation, including for cleanup closures and fresh stubs.
  // A later invocation's ambient ownership must never authorize A's object.
  const operation = projectOperations.getStore();
  return new Proxy(stub, {
    get(target, property) {
      if (property === "destroyCompute" || property === "perform")
        return () => Promise.reject(ownershipLost());
      if (
        NATIVE_OPERATIONS.includes(
          property as (typeof NATIVE_OPERATIONS)[number],
        )
      )
        return (...args: unknown[]) => {
          if (
            !operation ||
            operation.projectId !== projectId ||
            operation.signal.aborted
          )
            return Promise.reject(ownershipLost());
          return target
            .perform(
              operation.token,
              property as (typeof NATIVE_OPERATIONS)[number],
              args,
            )
            .then((result) => {
              if (
                result &&
                typeof result === "object" &&
                "kind" in result &&
                result.kind === "ownership_revoked"
              )
                throw ownershipLost();
              return result;
            }, receiveNativeFailure);
        };
      const value = Reflect.get(target, property);
      if (
        [
          "observePreparedSource",
          "observeWorkspace",
          "inspectGeneration",
          "inspectRole",
          "inspectCommand",
          "roleLogs",
          "captureSourceFiles",
          "inspectSourceCapture",
          "inspectSourceCaptureIfPresent",
          "openCapturedFile",
          "releaseSourceCapture",
        ].includes(String(property))
      )
        return (...args: unknown[]) =>
          Promise.resolve(Reflect.apply(value, target, args)).catch(
            receiveNativeFailure,
          );
      return typeof value === "function"
        ? (...args: unknown[]) => Reflect.apply(value, target, args)
        : value;
    },
  });
}

/** One authorized Worker request maps to one native waiting observation. */
export async function waitForProjectCommand(
  env: Env,
  projectId: string,
  executionId: string,
  cursor: { stdoutCursor: number; stderrCursor: number },
  requestedMs: number,
  deadlineMs: number,
  signal?: AbortSignal,
): Promise<CommandInspection> {
  assertInternalProjectId(projectId);
  return commandRequest(
    env,
    projectId,
    executionId,
    cursor,
    requestedMs,
    deadlineMs,
    "/private/command-wait",
    signal,
  );
}

export async function cancelProjectCommand(
  env: Env,
  projectId: string,
  executionId: string,
  deadlineMs: number,
): Promise<CommandInspection> {
  assertInternalProjectId(projectId);
  return commandRequest(
    env,
    projectId,
    executionId,
    { stdoutCursor: 0, stderrCursor: 0 },
    0,
    deadlineMs,
    "/private/command-cancel",
  );
}

async function commandRequest(
  env: Env,
  projectId: string,
  executionId: string,
  cursor: { stdoutCursor: number; stderrCursor: number },
  requestedMs: number,
  deadlineMs: number,
  path: string,
  signal?: AbortSignal,
): Promise<CommandInspection> {
  const request = new Request(`https://project-sandbox.internal${path}`, {
    method: "POST",
    body: JSON.stringify({ executionId, ...cursor, requestedMs, deadlineMs }),
    signal,
  });
  const response = await env.PROJECT_SANDBOX.getByName(projectId)
    .fetch(request)
    .catch(receiveNativeFailure);
  if (!response.ok)
    throw new Error(`Native command wait failed (${response.status})`);
  const bytes = await boundedBytes(response.body, 100_000, signal);
  return commandInspectionSchema.parse(
    JSON.parse(new TextDecoder().decode(bytes)),
  );
}

export class CloudflareWorkspaceComputeControl {
  constructor(private readonly env: Env) {}

  async retire(
    projectId: string,
    token: string,
    intentId: string,
  ): Promise<IdleRetirementOutcome> {
    assertInternalProjectId(projectId);
    const inspect = () =>
      this.env.PROJECT_SANDBOX.getByName(projectId).inspectIdleRetirement(
        intentId,
      );
    const previous = await inspect();
    if (previous !== null) return previous;
    try {
      const result = await this.env.PROJECT_SANDBOX.getByName(
        projectId,
      ).perform(token, "retireIdleCompute", [intentId]);
      if (result && typeof result === "object" && "retirement" in result)
        return result.retirement;
      throw ownershipLost();
    } catch (cause) {
      restoreNativeFailureContext(cause);
      let outcome: IdleRetirementOutcome | null;
      try {
        outcome = await inspect();
      } catch (inspection) {
        throw new AggregateError(
          [
            cause,
            enrichError(inspection, { phase: "idle_retirement.inspection" }),
          ],
          "Idle retirement and receipt inspection failed",
          { cause },
        );
      }
      if (outcome !== null) return outcome;
      throw cause;
    }
  }

  async destroy(projectId: string, reason: ComputeDestruction): Promise<void> {
    assertInternalProjectId(projectId);
    await this.env.PROJECT_SANDBOX.getByName(projectId).destroyCompute(reason);
  }
}

export type ProjectSandboxStub = ReturnType<typeof getProjectSandbox>;

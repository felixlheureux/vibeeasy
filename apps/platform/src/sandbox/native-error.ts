import { errors } from "@vibeeasy/contracts";
import {
  diagnosticData,
  enrichError,
  getDiagnosticContext,
  normalizeError,
  PRIVATE_ERROR_LIMITS,
  privateDiagnosticText,
  projectPrivateError,
} from "../errors.js";
import { Telemetry, type TelemetrySink } from "../observability.js";

/** The native receiver records origin stacks; the caller owns Sentry capture. */
export function captureNativeOrigin(
  error: unknown,
  env: { VIBEEASY_ENVIRONMENT?: string; VIBEEASY_RELEASE?: string },
  owner: string | { deployment_id: string },
  operation: string,
  sink?: TelemetrySink,
  operationId?: string,
): Error {
  const telemetry = new Telemetry(
    {
      service: "platform",
      environment: env.VIBEEASY_ENVIRONMENT ?? "local",
      release: env.VIBEEASY_RELEASE ?? "local",
      trace_id: crypto.randomUUID(),
    },
    {
      ...(typeof owner === "string" ? { project_id: owner } : owner),
      provider_operation: operation,
      operation_id: operationId,
    },
    sink,
  );
  const origin = telemetry.captureReceipt(error);
  // At the RPC output boundary retain only the existing bounded projection and
  // selected own fields. Do not transport provider objects or customer payloads.
  const projected = projectPrivateError(error);
  const copy = projected.exception;
  // Use the canonical node paths; never recurse into unselected provider data.
  const locate = (root: unknown, id: number): unknown => {
    if (id === 0) return root;
    const node = projected.evidence.nodes[id];
    if (!node || node.parent === undefined) return undefined;
    const parent = locate(root, node.parent);
    return node.relation === "cause"
      ? diagnosticData(parent, "cause")
      : diagnosticData(
          diagnosticData(parent, "errors"),
          String(node.index ?? 0),
        );
  };
  let remaining = Math.max(
    0,
    PRIVATE_ERROR_LIMITS.totalBytes -
      new TextEncoder().encode(JSON.stringify(projected.evidence)).length,
  );
  for (const node of projected.evidence.nodes) {
    const target = locate(copy, node.id);
    if (!(target instanceof Error)) continue;
    if (node.fields) Object.assign(target, node.fields);
    const original = locate(error, node.id);
    // Pinned SDK recognizers require these selected string properties after RPC.
    // Dropping them would turn definite file/protocol failures into uncertainty.
    const name = diagnosticData(original, "name");
    if (
      typeof name === "string" &&
      [
        "SandboxFileError",
        "SandboxBackupError",
        "SandboxProtocolError",
      ].includes(name)
    ) {
      for (const key of ["path", "destination", "detail"]) {
        const raw = diagnosticData(original, key);
        if (typeof raw !== "string") continue;
        const safe = privateDiagnosticText(raw, Math.min(512, remaining));
        remaining = Math.max(0, remaining - safe.bytes);
        Object.assign(target, { [key]: safe.text });
      }
    }
  }
  Object.assign(copy, {
    diagnostic: getDiagnosticContext(error),
    nativeOrigin: {
      status: origin?.console === "emitted" ? "emitted" : "not_emitted",
      ...(origin ? { error_id: origin.error_id } : {}),
    },
  });
  return copy;
}

/** Called only on trusted native receiver failures, never on customer output. */
export function restoreNativeFailureContext<T>(error: T): T {
  // Reconciliation may wrap the native failure before another RPC hop. Restore
  // each retained node, using the canonical bounded, data-only graph traversal.
  for (const node of projectPrivateError(error).objects) {
    const origin = diagnosticData(node, "nativeOrigin");
    const id = diagnosticData(origin, "error_id");
    const context = diagnosticData(node, "diagnostic");
    if (typeof context === "object" && context !== null)
      enrichError(node, context);
    if (
      diagnosticData(origin, "status") === "emitted" &&
      typeof id === "string" &&
      /^[0-9a-f-]{36}$/.test(id)
    )
      enrichError(node, { origin_error_id: id });
  }
  return error;
}

export function receiveNativeFailure(error: unknown): never {
  restoreNativeFailureContext(error);
  const code = diagnosticData(error, "code");
  if (typeof code === "string" && Object.hasOwn(errors, code)) {
    const normalized = normalizeError(error);
    throw enrichError(normalized, getDiagnosticContext(error) ?? {});
  }
  // Unclassified native failures still cannot establish non-execution.
  throw error;
}

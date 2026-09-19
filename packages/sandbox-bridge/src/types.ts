import type { DurableObjectNamespace } from "@cloudflare/workers-types";
import type { Sandbox } from "./bridge_do.js";

// Command execution state machine
export type CommandState = "accepted" | "applying" | "applied" | "terminal_failed";
export type PreviewStatus = "pending" | "ready" | "stopped" | "error";

// Durable Object SQLite persisted fence record
export interface FenceRecord {
  preview_id: string;
  accepted_generation: number;
  accepted_command: string;
  accepted_fingerprint: string;
  command_state: CommandState;
  current_revision_id: string | null;
  dev_process_id: string | null;
  dev_process_revision_id: string | null;
  preview_token: string;
  status: PreviewStatus;
  error_code: string | null;
  error_message: string | null;
  url: string | null;
  updated_at: string;
}

// Wire format matching Go BridgeRuntimeResponse
export interface BridgeRuntimeResponse {
  preview_id: string;
  status: PreviewStatus;
  url?: string;
  current_revision_id?: string;
  accepted_generation: number;
  error_code?: string;
  error_message?: string;
  updated_at?: string;
}

// Wire format matching Go BridgeErrorResponse
export interface BridgeErrorResponse {
  error: string;
  code: string;
  message: string;
  accepted_generation?: number;
}

// Wire format matching Go BridgeLogsResponse
export interface BridgeLogsResponse {
  preview_id: string;
  logs: string[];
}

// Domain error classes with status codes
export class BridgeError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = "BridgeError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export class StaleGenerationError extends BridgeError {
  readonly acceptedGeneration: number;

  constructor(acceptedGeneration: number) {
    super(
      409,
      "PREVIEW_STALE_GENERATION",
      `preview command generation is superseded (accepted: ${acceptedGeneration})`
    );
    this.name = "StaleGenerationError";
    this.acceptedGeneration = acceptedGeneration;
  }
}

export class GenerationConflictError extends BridgeError {
  readonly acceptedGeneration: number;

  constructor(acceptedGeneration: number, message?: string) {
    super(
      409,
      "PREVIEW_GENERATION_CONFLICT",
      message || `conflicting command at same generation (accepted: ${acceptedGeneration})`
    );
    this.name = "GenerationConflictError";
    this.acceptedGeneration = acceptedGeneration;
  }
}

export class ValidationError extends BridgeError {
  constructor(message: string) {
    super(400, "VALIDATION_FAILED", message);
    this.name = "ValidationError";
  }
}

export class UnauthorizedError extends BridgeError {
  constructor(message = "unauthorized") {
    super(401, "UNAUTHORIZED", message);
    this.name = "UnauthorizedError";
  }
}

export class NotFoundError extends BridgeError {
  constructor(resource: string) {
    super(404, "NOT_FOUND", `${resource} not found`);
    this.name = "NotFoundError";
  }
}

export class ContainerExecutionError extends BridgeError {
  constructor(code: string, message: string) {
    super(500, code, message);
    this.name = "ContainerExecutionError";
  }
}

// Worker environment
export interface Env {
  Sandbox: DurableObjectNamespace<Sandbox>;
  BRIDGE_AUTH_TOKEN?: string;
  PREVIEW_SIGNING_SECRET?: string;
  ALLOW_INSECURE_TEST_AUTH?: string;
}

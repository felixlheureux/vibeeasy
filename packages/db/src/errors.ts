import { type ErrorCode, errors } from "@vibeeasy/contracts";

export class VibeEasyDbError extends Error {
  readonly code: ErrorCode;
  readonly status: number;

  constructor(
    code: ErrorCode,
    options?: { cause?: unknown; message?: string },
  ) {
    const definition = errors[code];
    super(options?.message ?? definition?.detail ?? code, {
      cause: options?.cause,
    });
    this.name = "VibeEasyDbError";
    this.code = code;
    this.status = definition?.status ?? 500;
  }
}

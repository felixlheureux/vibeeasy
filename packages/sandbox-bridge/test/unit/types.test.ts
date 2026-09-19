import { describe, it, expect } from "vitest";
import {
  StaleGenerationError,
  GenerationConflictError,
  ValidationError,
  UnauthorizedError,
  NotFoundError,
  ContainerExecutionError,
} from "../../src/types.js";

describe("error classes and status codes", () => {
  it("maps StaleGenerationError to 409 with acceptedGeneration", () => {
    const err = new StaleGenerationError(5);
    expect(err.statusCode).toBe(409);
    expect(err.code).toBe("PREVIEW_STALE_GENERATION");
    expect(err.acceptedGeneration).toBe(5);
  });

  it("maps GenerationConflictError to 409 with acceptedGeneration", () => {
    const err = new GenerationConflictError(5);
    expect(err.statusCode).toBe(409);
    expect(err.code).toBe("PREVIEW_GENERATION_CONFLICT");
    expect(err.acceptedGeneration).toBe(5);
  });

  it("maps ValidationError to 400", () => {
    const err = new ValidationError("missing lockfile");
    expect(err.statusCode).toBe(400);
    expect(err.code).toBe("VALIDATION_FAILED");
  });

  it("maps UnauthorizedError to 401", () => {
    const err = new UnauthorizedError();
    expect(err.statusCode).toBe(401);
    expect(err.code).toBe("UNAUTHORIZED");
  });

  it("maps NotFoundError to 404", () => {
    const err = new NotFoundError("preview");
    expect(err.statusCode).toBe(404);
    expect(err.code).toBe("NOT_FOUND");
  });

  it("maps ContainerExecutionError to 500", () => {
    const err = new ContainerExecutionError("RUNTIME_START_FAILED", "timeout");
    expect(err.statusCode).toBe(500);
    expect(err.code).toBe("RUNTIME_START_FAILED");
  });
});

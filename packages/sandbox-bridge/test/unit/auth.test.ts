import { describe, it, expect } from "vitest";
import { authenticateBearer } from "../../src/auth.js";
import { UnauthorizedError } from "../../src/types.js";

describe("Bearer authentication", () => {
  const validToken = "my-secret-token-abcdef-123456";

  it("succeeds with valid bearer token", () => {
    expect(() =>
      authenticateBearer(`Bearer ${validToken}`, validToken)
    ).not.toThrow();
  });

  it("fails closed when secret is not configured in environment", () => {
    expect(() =>
      authenticateBearer(`Bearer ${validToken}`, undefined)
    ).toThrow(UnauthorizedError);

    expect(() =>
      authenticateBearer(`Bearer ${validToken}`, "")
    ).toThrow(UnauthorizedError);
  });

  it("permits missing secret only when explicit allowInsecureTestAuth is true", () => {
    expect(() =>
      authenticateBearer(undefined, undefined, "true")
    ).not.toThrow();
  });

  it("rejects missing authorization header", () => {
    expect(() => authenticateBearer(null, validToken)).toThrow(
      UnauthorizedError
    );
    expect(() => authenticateBearer(undefined, validToken)).toThrow(
      UnauthorizedError
    );
  });

  it("rejects non-Bearer scheme", () => {
    expect(() => authenticateBearer(`Basic ${validToken}`, validToken)).toThrow(
      UnauthorizedError
    );
  });

  it("rejects token with mismatched length safely without throwing exceptions", () => {
    expect(() =>
      authenticateBearer("Bearer short", validToken)
    ).toThrow(UnauthorizedError);
    expect(() =>
      authenticateBearer(`Bearer ${validToken}extra`, validToken)
    ).toThrow(UnauthorizedError);
  });

  it("rejects same-length invalid token", () => {
    const wrongToken = validToken.slice(0, -1) + "X";
    expect(() =>
      authenticateBearer(`Bearer ${wrongToken}`, validToken)
    ).toThrow(UnauthorizedError);
  });
});

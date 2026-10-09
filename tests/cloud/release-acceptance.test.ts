import { expect, it } from "vitest";
import { failureEvidence } from "./release-acceptance.js";

it("retains the Website assertion location without external message or stack content", () => {
  const error = new Error("secret-token and untrusted response body");
  error.stack =
    "Error: secret-token\n at tests/cloud/website-template.cloud.test.ts:195:13\n external secret-token";
  const evidence = failureEvidence(error);
  expect(evidence.location).toBe("website-template.cloud.test.ts:195:13");
  expect(JSON.stringify(evidence)).not.toContain("secret-token");
  expect(JSON.stringify(evidence)).not.toContain("untrusted response");
});

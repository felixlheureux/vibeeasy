import { expect, it } from "vitest";
import { failureEvidence } from "./release-acceptance.js";

it.each(["website-template", "game-template"])(
  "retains the %s assertion location without external message or stack content",
  (template) => {
    const error = new Error("secret-token and untrusted response body");
    error.stack = `Error: secret-token\n at tests/cloud/${template}.cloud.test.ts:195:13\n external secret-token`;
    const evidence = failureEvidence(error);
    expect(evidence.location).toBe(`${template}.cloud.test.ts:195:13`);
    expect(JSON.stringify(evidence)).not.toContain("secret-token");
    expect(JSON.stringify(evidence)).not.toContain("untrusted response");
  },
);

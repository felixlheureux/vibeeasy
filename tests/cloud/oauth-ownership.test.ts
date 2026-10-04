import { describe, expect, it, vi } from "vitest";
import { CloudOAuthFlow } from "./oauth.js";
import { PostgresFixture } from "./providers/postgres.js";

// Admission is the narrow privileged fixture seam; no SQL semantics are faked.
describe("cloud OAuth fixture ownership", () => {
  it("records the exact cleanup identity before signup can fail", async () => {
    const postgres = new PostgresFixture({
      databaseUrl: "postgresql://localhost/unused",
      destructiveTestsAllowed: true,
    });
    let ownedEmail: string | undefined;
    const admit = vi
      .spyOn(postgres, "admitEmail")
      .mockImplementation(async (email) => {
        expect(ownedEmail).toBe(email);
      });
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
      expect(admit).toHaveBeenCalledWith(ownedEmail);
      throw new Error("signup unavailable");
    });
    try {
      await expect(
        CloudOAuthFlow.create(
          "https://auth.example.invalid",
          "cloud-owned",
          postgres,
          (email) => {
            ownedEmail = email;
          },
        ),
      ).rejects.toThrow("signup unavailable");
      expect(ownedEmail).toMatch(/^cloud-owned-.+@example\.invalid$/);
    } finally {
      await postgres.close();
    }
  });
});

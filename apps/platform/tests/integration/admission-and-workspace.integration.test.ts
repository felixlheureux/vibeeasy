import { newUuidV7 } from "@vibeeasy/contracts";
import {
  checkUserAdmission,
  consumeBetaAdmission,
  createBetaAdmission,
  createConnectedDatabase,
  ensureUserWorkspace,
  requireUserWorkspace,
  resolveUserWorkspace,
  revokeBetaAdmission,
  schema,
  verifyBetaAdmission,
} from "@vibeeasy/db";
import { eq, inArray } from "drizzle-orm";
import { afterAll, describe, expect, inject, it } from "vitest";

describe("closed-beta admission and workspace persistence", async () => {
  const dbHandle = await createConnectedDatabase({
    HYPERDRIVE: { connectionString: inject("databaseUrl") },
  });
  const db = dbHandle.db;

  const createdUserIds: string[] = [];
  const createdAdmissionIds: string[] = [];

  async function createTestUser(name = "Test User"): Promise<string> {
    const id = `user_${newUuidV7().replace(/-/g, "")}`;
    await db.insert(schema.user).values({
      id,
      name,
      email: `${id}@example.com`,
    });
    createdUserIds.push(id);
    return id;
  }

  afterAll(async () => {
    if (createdAdmissionIds.length > 0) {
      await db
        .delete(schema.betaAdmissions)
        .where(inArray(schema.betaAdmissions.id, createdAdmissionIds));
    }
    if (createdUserIds.length > 0) {
      // workspaceMembers and workspaces cleanup
      const members = await db
        .select({ workspaceId: schema.workspaceMembers.workspaceId })
        .from(schema.workspaceMembers)
        .where(inArray(schema.workspaceMembers.userId, createdUserIds));

      const workspaceIds = members.map((m) => m.workspaceId);
      if (workspaceIds.length > 0) {
        await db
          .delete(schema.workspaces)
          .where(inArray(schema.workspaces.id, workspaceIds));
      }

      await db
        .delete(schema.user)
        .where(inArray(schema.user.id, createdUserIds));
    }
    await dbHandle.close();
  });

  describe("workspace convergence", () => {
    it("ensures a workspace and owner membership for a new user", async () => {
      const userId = await createTestUser("Alice");

      const resolvedBefore = await resolveUserWorkspace(db, userId);
      expect(resolvedBefore).toBeNull();
      await expect(requireUserWorkspace(db, userId)).rejects.toMatchObject({
        code: "workspace.not_found",
      });

      const workspace = await ensureUserWorkspace(db, userId, {
        name: "Alice's Workspace",
      });
      expect(workspace.id).toBeDefined();
      expect(workspace.name).toBe("Alice's Workspace");
      expect(workspace.slug).toBe(`workspace-${userId}`);

      // Owner membership must exist
      const [member] = await db
        .select()
        .from(schema.workspaceMembers)
        .where(eq(schema.workspaceMembers.userId, userId));
      expect(member).toBeDefined();
      expect(member?.workspaceId).toBe(workspace.id);
      expect(member?.role).toBe("owner");

      // Repeated ensure call converges idempotently
      const repeated = await ensureUserWorkspace(db, userId);
      expect(repeated.id).toBe(workspace.id);
      expect(repeated.slug).toBe(workspace.slug);

      // Resolve returns the workspace
      const resolved = await resolveUserWorkspace(db, userId);
      expect(resolved).toEqual(workspace);
      const required = await requireUserWorkspace(db, userId);
      expect(required).toEqual(workspace);
    });

    it("converges concurrent ensure calls to the exact same workspace", async () => {
      const userId = await createTestUser("Bob");

      // Fire 5 concurrent ensure calls
      const results = await Promise.all([
        ensureUserWorkspace(db, userId),
        ensureUserWorkspace(db, userId),
        ensureUserWorkspace(db, userId),
        ensureUserWorkspace(db, userId),
        ensureUserWorkspace(db, userId),
      ]);

      const firstId = results[0]?.id;
      for (const res of results) {
        expect(res.id).toBe(firstId);
      }

      // Exactly one workspace exists for Bob
      const members = await db
        .select()
        .from(schema.workspaceMembers)
        .where(eq(schema.workspaceMembers.userId, userId));
      expect(members).toHaveLength(1);
    });
  });

  describe("closed-beta admission lifecycle", () => {
    it("creates, verifies, and consumes token-based admission", async () => {
      const userId = await createTestUser("Charlie");

      const created = await createBetaAdmission(db, {
        note: "Charlie VIP invite",
      });
      createdAdmissionIds.push(created.admission.id);

      expect(created.rawToken).toMatch(/^vbe_beta_[A-Za-z0-9_-]{43}$/);
      expect(created.admission.tokenHash).toHaveLength(64);
      expect(created.admission.consumedAt).toBeNull();
      expect(created.admission.claimedByUserId).toBeNull();

      // Verify token
      const verified = await verifyBetaAdmission(db, {
        token: created.rawToken,
      });
      expect(verified.id).toBe(created.admission.id);

      // Consume token for Charlie
      const consumed = await consumeBetaAdmission(db, {
        admissionId: created.admission.id,
        userId,
      });
      expect(consumed.consumedAt).toBeInstanceOf(Date);
      expect(consumed.claimedByUserId).toBe(userId);

      // Idempotent retry by Charlie succeeds
      const retriedVerify = await verifyBetaAdmission(db, {
        token: created.rawToken,
        userId,
      });
      expect(retriedVerify.id).toBe(created.admission.id);

      const retriedConsume = await consumeBetaAdmission(db, {
        admissionId: created.admission.id,
        userId,
      });
      expect(retriedConsume.claimedByUserId).toBe(userId);

      // Returning user check passes
      const userAdmission = await checkUserAdmission(db, userId);
      expect(userAdmission.id).toBe(created.admission.id);

      // Different user cannot consume already-consumed admission
      const otherUserId = await createTestUser("Eve");
      await expect(
        verifyBetaAdmission(db, {
          token: created.rawToken,
          userId: otherUserId,
        }),
      ).rejects.toMatchObject({
        code: "admission.already_consumed",
      });

      await expect(
        consumeBetaAdmission(db, {
          admissionId: created.admission.id,
          userId: otherUserId,
        }),
      ).rejects.toMatchObject({
        code: "admission.already_consumed",
      });
    });

    it("enforces expiration and revocation", async () => {
      const userId = await createTestUser("Dave");

      // 1. Expired admission
      const expired = await createBetaAdmission(db, {
        expiresAt: new Date(Date.now() - 60_000), // expired 1 min ago
      });
      createdAdmissionIds.push(expired.admission.id);

      await expect(
        verifyBetaAdmission(db, { token: expired.rawToken }),
      ).rejects.toMatchObject({
        code: "admission.expired",
      });

      await expect(
        consumeBetaAdmission(db, {
          admissionId: expired.admission.id,
          userId,
        }),
      ).rejects.toMatchObject({
        code: "admission.expired",
      });

      // 2. Revoked admission
      const toRevoke = await createBetaAdmission(db, {});
      createdAdmissionIds.push(toRevoke.admission.id);

      await revokeBetaAdmission(db, toRevoke.admission.id);

      await expect(
        verifyBetaAdmission(db, { token: toRevoke.rawToken }),
      ).rejects.toMatchObject({
        code: "admission.revoked",
      });

      await expect(
        consumeBetaAdmission(db, {
          admissionId: toRevoke.admission.id,
          userId,
        }),
      ).rejects.toMatchObject({
        code: "admission.revoked",
      });
    });

    it("verifies and consumes email-only admission", async () => {
      const email = `frank-${newUuidV7().slice(-8)}@example.com`;
      const userId = await createTestUser("Frank");

      const created = await createBetaAdmission(db, {
        email,
        generateToken: false,
      });
      createdAdmissionIds.push(created.admission.id);
      expect(created.rawToken).toBeUndefined();
      expect(created.admission.email).toBe(email);

      // Verify by email
      const verified = await verifyBetaAdmission(db, { email });
      expect(verified.id).toBe(created.admission.id);

      // Consume for Frank
      const consumed = await consumeBetaAdmission(db, {
        admissionId: created.admission.id,
        userId,
      });
      expect(consumed.claimedByUserId).toBe(userId);

      // Check user admission for returning user
      const check = await checkUserAdmission(db, userId);
      expect(check.id).toBe(created.admission.id);
    });

    it("rejects unknown or invalid admission tokens", async () => {
      await expect(
        verifyBetaAdmission(db, {
          token: "vbe_beta_not_a_real_token_12345678901234567890",
        }),
      ).rejects.toMatchObject({
        code: "admission.not_found",
      });

      await expect(
        checkUserAdmission(db, "non_existent_user"),
      ).rejects.toMatchObject({
        code: "admission.not_found",
      });
    });
  });
});

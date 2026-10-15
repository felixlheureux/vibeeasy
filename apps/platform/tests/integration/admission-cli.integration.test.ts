import { newUuidV7 } from "@vibeeasy/contracts";
import {
  consumeBetaAdmission,
  createConnectedDatabase,
  schema,
  verifyBetaAdmission,
} from "@vibeeasy/db";
import { inArray } from "drizzle-orm";
import { afterAll, describe, expect, inject, it } from "vitest";
import { runCli } from "../../../../scripts/admission/cli.js";

describe("Task 60 — Closed-Beta Admission Maintainer CLI Integration", async () => {
  const dbHandle = await createConnectedDatabase({
    HYPERDRIVE: { connectionString: inject("databaseUrl") },
  });
  const db = dbHandle.db;

  const createdAdmissionIds: string[] = [];
  const createdUserIds: string[] = [];

  afterAll(async () => {
    if (createdAdmissionIds.length > 0) {
      await db
        .delete(schema.betaAdmissions)
        .where(inArray(schema.betaAdmissions.id, createdAdmissionIds));
    }
    if (createdUserIds.length > 0) {
      await db
        .delete(schema.user)
        .where(inArray(schema.user.id, createdUserIds));
    }
    await dbHandle.close();
  });

  it("issues an email-based admission and inspects it", async () => {
    const testEmail = `test_cli_${Date.now()}@example.com`;
    let issueOutput = "";

    const issueExit = await runCli(
      [
        "issue",
        "--env",
        "development",
        "--email",
        testEmail,
        "--note",
        "Integration test cohort",
        "--json",
      ],
      {
        db,
        stdout: (msg) => {
          issueOutput += msg;
        },
      },
    );

    expect(issueExit).toBe(0);
    const parsedIssue = JSON.parse(issueOutput);
    expect(parsedIssue.id).toBeDefined();
    expect(parsedIssue.email).toBe(testEmail);
    expect(parsedIssue.status).toBe("active");
    expect(parsedIssue.tokenHash).toBeUndefined(); // strictly never exposed
    createdAdmissionIds.push(parsedIssue.id);

    // Inspect by ID
    let inspectOutput = "";
    const inspectExit = await runCli(
      ["inspect", parsedIssue.id, "--env", "development", "--json"],
      {
        db,
        stdout: (msg) => {
          inspectOutput += msg;
        },
      },
    );

    expect(inspectExit).toBe(0);
    const parsedInspect = JSON.parse(inspectOutput);
    expect(parsedInspect.id).toBe(parsedIssue.id);
    expect(parsedInspect.status).toBe("active");
    expect(parsedInspect.email).toBe(testEmail);
    expect(parsedInspect.tokenHash).toBeUndefined();
  });

  it("issues a token-based admission, outputs raw token once, and inspects by token", async () => {
    let issueOutput = "";
    const issueExit = await runCli(
      [
        "issue",
        "--env",
        "development",
        "--generate-token",
        "--note",
        "Token invite test",
        "--json",
      ],
      {
        db,
        stdout: (msg) => {
          issueOutput += msg;
        },
      },
    );

    expect(issueExit).toBe(0);
    const parsedIssue = JSON.parse(issueOutput);
    expect(parsedIssue.id).toBeDefined();
    expect(parsedIssue.has_token).toBe(true);
    expect(parsedIssue.raw_token).toMatch(/^vbe_beta_[a-zA-Z0-9_-]+$/);
    expect(parsedIssue.tokenHash).toBeUndefined();
    const invite = new URL(parsedIssue.invite_url);
    expect(invite.origin).toBe("https://dash.vibeeasy.dev");
    expect(invite.pathname).toBe("/signup");
    expect(invite.searchParams.get("invite")).toBe(parsedIssue.raw_token);
    createdAdmissionIds.push(parsedIssue.id);

    // Inspect by raw token
    let inspectOutput = "";
    const inspectExit = await runCli(
      ["inspect", parsedIssue.raw_token, "--env", "development", "--json"],
      {
        db,
        stdout: (msg) => {
          inspectOutput += msg;
        },
      },
    );

    expect(inspectExit).toBe(0);
    const parsedInspect = JSON.parse(inspectOutput);
    expect(parsedInspect.id).toBe(parsedIssue.id);
    expect(parsedInspect.status).toBe("active");
    expect(parsedInspect.tokenHash).toBeUndefined();
    expect(parsedInspect.raw_token).toBeUndefined();
    expect(parsedInspect.invite_url).toBeUndefined();
    expect(inspectOutput).not.toContain(parsedIssue.raw_token);
  });

  it("rejects issuing a duplicate admission for an active email without --force, but allows with --force", async () => {
    const email = `convergent_${Date.now()}@example.com`;

    // 1. Initial issue
    let out1 = "";
    const exit1 = await runCli(
      ["issue", "--env", "development", "--email", email, "--json"],
      {
        db,
        stdout: (msg) => {
          out1 += msg;
        },
      },
    );
    expect(exit1).toBe(0);
    const first = JSON.parse(out1);
    createdAdmissionIds.push(first.id);

    // 2. Duplicate issue without --force -> rejected with code 3 (domain error)
    let out2 = "";
    const exit2 = await runCli(
      ["issue", "--env", "development", "--email", email, "--json"],
      {
        db,
        stdout: (msg) => {
          out2 += msg;
        },
      },
    );
    expect(exit2).toBe(3);
    const errJson = JSON.parse(out2);
    expect(errJson.error).toBe("admission.already_active");

    // 3. Issue with --force -> succeeds and creates new row
    let out3 = "";
    const exit3 = await runCli(
      ["issue", "--env", "development", "--email", email, "--force", "--json"],
      {
        db,
        stdout: (msg) => {
          out3 += msg;
        },
      },
    );
    expect(exit3).toBe(0);
    const second = JSON.parse(out3);
    expect(second.id).not.toBe(first.id);
    createdAdmissionIds.push(second.id);
  });

  it("detects already admitted/consumed user and rejects duplicate issue without --force", async () => {
    const email = `claimed_user_${Date.now()}@example.com`;

    // 1. Create admission and consume it with a test user
    let out1 = "";
    await runCli(
      ["issue", "--env", "development", "--email", email, "--json"],
      {
        db,
        stdout: (msg) => {
          out1 += msg;
        },
      },
    );
    const admission = JSON.parse(out1);
    createdAdmissionIds.push(admission.id);

    const userId = `user_${newUuidV7().replace(/-/g, "")}`;
    await db.insert(schema.user).values({
      id: userId,
      name: "Admitted User",
      email,
    });
    createdUserIds.push(userId);

    await consumeBetaAdmission(db, {
      admissionId: admission.id,
      userId,
    });

    // 2. Try to issue admission again for this user without --force
    let out2 = "";
    const exit2 = await runCli(
      ["issue", "--env", "development", "--email", email, "--json"],
      {
        db,
        stdout: (msg) => {
          out2 += msg;
        },
      },
    );
    expect(exit2).toBe(3);
    const errJson = JSON.parse(out2);
    expect(errJson.error).toBe("admission.already_admitted");
  });

  it("revokes an admission and handles repeated revoke idempotently", async () => {
    // 1. Issue
    let out1 = "";
    await runCli(
      [
        "issue",
        "--env",
        "development",
        "--email",
        `to_revoke_${Date.now()}@example.com`,
        "--json",
      ],
      {
        db,
        stdout: (msg) => {
          out1 += msg;
        },
      },
    );
    const created = JSON.parse(out1);
    createdAdmissionIds.push(created.id);

    // 2. Revoke
    let out2 = "";
    const exitRevoke1 = await runCli(
      ["revoke", created.id, "--env", "development", "--json"],
      {
        db,
        stdout: (msg) => {
          out2 += msg;
        },
      },
    );
    expect(exitRevoke1).toBe(0);
    const revoked1 = JSON.parse(out2);
    expect(revoked1.status).toBe("revoked");
    expect(revoked1.revoked_at).not.toBeNull();

    // 3. Verify admission is revoked in DB service
    await expect(
      verifyBetaAdmission(db, { email: created.email }),
    ).rejects.toThrow(/revoked/i);

    // 4. Repeated revoke -> idempotent convergence (exit 0, already_revoked)
    let out3 = "";
    const exitRevoke2 = await runCli(
      ["revoke", created.id, "--env", "development", "--json"],
      {
        db,
        stdout: (msg) => {
          out3 += msg;
        },
      },
    );
    expect(exitRevoke2).toBe(0);
    const revoked2 = JSON.parse(out3);
    expect(revoked2.status).toBe("revoked");
    expect(revoked2.already_revoked).toBe(true);
  });

  it("returns exit code 3 on inspecting non-existent admission", async () => {
    const fakeId = newUuidV7();
    let out = "";
    const exit = await runCli(
      ["inspect", fakeId, "--env", "development", "--json"],
      {
        db,
        stdout: (msg) => {
          out += msg;
        },
      },
    );

    expect(exit).toBe(3);
    const err = JSON.parse(out);
    expect(err.error).toBe("admission.not_found");
  });

  it("returns exit code 3 on revoking non-existent admission", async () => {
    const fakeId = newUuidV7();
    let out = "";
    const exit = await runCli(
      ["revoke", fakeId, "--env", "development", "--json"],
      {
        db,
        stdout: (msg) => {
          out += msg;
        },
      },
    );

    expect(exit).toBe(3);
    const err = JSON.parse(out);
    expect(err.error).toBe("admission.not_found");
  });
});

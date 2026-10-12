import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import type { BetaAdmission, Database } from "@vibeeasy/db";
import { describe, expect, it, vi } from "vitest";
import {
  parseCliArgs,
  parseDuration,
  runCli,
} from "../scripts/admission/cli.js";
import {
  formatAdmissionView,
  getHelpText,
  redactOutputString,
  renderAdmissionPlain,
} from "../scripts/admission/render.js";

describe("Task 60 — Closed-Beta Admission Maintainer Tooling", () => {
  it("preserves the TypeScript loader when Doppler relaunches the CLI", () => {
    const directory = mkdtempSync(join(tmpdir(), "admission-launcher-"));
    try {
      const doppler = join(directory, "doppler");
      writeFileSync(doppler, `#!/bin/sh
if [ "$1" = "--version" ]; then exit 0; fi
while [ "$1" != "--" ]; do shift; done
shift
export DOPPLER_CONFIG=dev_ops
exec "$@"
`);
      chmodSync(doppler, 0o700);
      const env = { ...process.env, PATH: `${directory}${delimiter}${process.env.PATH}` };
      delete env.DATABASE_URL;
      delete env.DOPPLER_CONFIG;
      const result = spawnSync(process.execPath, ["--import", "tsx", "scripts/admission.ts", "inspect", "fixture", "--env", "development"], { env, encoding: "utf8" });
      expect(result.status).toBe(2);
      expect(result.stderr).toContain("Cannot resolve the development admission database from OpenTofu output");
      expect(result.stderr).not.toContain("ERR_MODULE_NOT_FOUND");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  describe("Duration parsing", () => {
    it("parses valid duration formats correctly", () => {
      expect(parseDuration("30s")).toBe(30 * 1000);
      expect(parseDuration("15m")).toBe(15 * 60 * 1000);
      expect(parseDuration("2h")).toBe(2 * 60 * 60 * 1000);
      expect(parseDuration("7d")).toBe(7 * 24 * 60 * 60 * 1000);
      expect(parseDuration("30d")).toBe(30 * 24 * 60 * 60 * 1000);
      expect(parseDuration("10")).toBe(10 * 24 * 60 * 60 * 1000); // default unit is days
    });

    it("throws on invalid duration syntax", () => {
      expect(() => parseDuration("invalid")).toThrow(/Invalid duration/);
      expect(() => parseDuration("")).toThrow(/Invalid duration/);
    });
  });

  describe("CLI Argument Parsing", () => {
    it("parses issue command and options", () => {
      const opts = parseCliArgs([
        "issue",
        "--env",
        "development",
        "--email",
        "user@example.com",
        "--note",
        "Cohort 1",
        "--expires-in",
        "14d",
        "--generate-token",
      ]);

      expect(opts.command).toBe("issue");
      expect(opts.env).toBe("development");
      expect(opts.email).toBe("user@example.com");
      expect(opts.note).toBe("Cohort 1");
      expect(opts.expiresIn).toBe("14d");
      expect(opts.generateToken).toBe(true);
    });

    it("parses inspect positional identifiers", () => {
      const byEmail = parseCliArgs(["inspect", "user@example.com", "--env", "local"]);
      expect(byEmail.command).toBe("inspect");
      expect(byEmail.email).toBe("user@example.com");

      const byToken = parseCliArgs(["inspect", "vbe_beta_abc123", "--env", "local"]);
      expect(byToken.command).toBe("inspect");
      expect(byToken.token).toBe("vbe_beta_abc123");

      const byUser = parseCliArgs(["inspect", "user_0192458a", "--env", "local"]);
      expect(byUser.command).toBe("inspect");
      expect(byUser.userId).toBe("user_0192458a");

      const byId = parseCliArgs(["inspect", "0192458a-uuid", "--env", "local"]);
      expect(byId.command).toBe("inspect");
      expect(byId.id).toBe("0192458a-uuid");
    });

    it("parses revoke command with ID", () => {
      const opts = parseCliArgs(["revoke", "0192458a-uuid", "--env", "development"]);
      expect(opts.command).toBe("revoke");
      expect(opts.id).toBe("0192458a-uuid");
      expect(opts.env).toBe("development");
    });

    it("parses production confirmation flag", () => {
      const opts = parseCliArgs([
        "issue",
        "--env",
        "production",
        "--confirm-production",
        "--email",
        "user@example.com",
      ]);
      expect(opts.confirmProduction).toBe(true);
    });

    it("throws on unknown options", () => {
      expect(() => parseCliArgs(["issue", "--unknown-flag"])).toThrow(/Unknown option/);
    });
  });

  describe("Environment & Production Safety Invariants", () => {
    it("fails with exit code 2 if --env is missing (fails before DB connection)", async () => {
      let errOutput = "";
      const exitCode = await runCli(["issue", "--email", "user@example.com"], {
        stderr: (msg) => {
          errOutput += msg;
        },
      });

      expect(exitCode).toBe(2);
      expect(errOutput).toContain("Missing required --env option");
    });

    it("fails with exit code 2 if --env is invalid", async () => {
      let errOutput = "";
      const exitCode = await runCli(["inspect", "user@example.com", "--env", "staging"], {
        stderr: (msg) => {
          errOutput += msg;
        },
      });

      expect(exitCode).toBe(2);
      expect(errOutput).toContain("Unknown environment \"staging\"");
    });

    it("refuses production mutation (issue) without --confirm-production", async () => {
      let errOutput = "";
      const exitCode = await runCli(["issue", "--env", "production", "--email", "user@example.com"], {
        stderr: (msg) => {
          errOutput += msg;
        },
      });

      expect(exitCode).toBe(2);
      expect(errOutput).toContain("Mutating production requires explicit --confirm-production flag");
    });

    it("refuses production mutation (revoke) without --confirm-production", async () => {
      let errOutput = "";
      const exitCode = await runCli(["revoke", "some-uuid", "--env", "production"], {
        stderr: (msg) => {
          errOutput += msg;
        },
      });

      expect(exitCode).toBe(2);
      expect(errOutput).toContain("Mutating production requires explicit --confirm-production flag");
    });

    it("allows non-mutating inspect in production without --confirm-production", async () => {
      const mockDb = {
        select: vi.fn().mockReturnValue({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue([]),
            }),
          }),
        }),
      } as unknown as Database;

      let errOutput = "";
      const exitCode = await runCli(["inspect", "some-uuid", "--env", "production"], {
        db: mockDb,
        stderr: (msg) => {
          errOutput += msg;
        },
      });

      // Does not fail with code 2 safety error; proceeds to lookup and fails with code 3 (not found)
      expect(exitCode).toBe(3);
      expect(errOutput).toContain("Admission not found");
    });
  });

  describe("Secret and Hash Redaction", () => {
    it("redacts connection strings with passwords from output", () => {
      const raw = "Connecting to postgres://admin:supersecret@db.internal.neon.tech:5432/vibeeasy";
      const redacted = redactOutputString(raw);
      expect(redacted).not.toContain("supersecret");
      expect(redacted).toContain("postgres://[REDACTED_CREDENTIALS]@db.internal.neon.tech:5432/vibeeasy");
    });

    it("redacts 64-character SHA-256 verifier hashes from output", () => {
      const hash = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
      const raw = `Found token hash: ${hash}`;
      const redacted = redactOutputString(raw);
      expect(redacted).not.toContain(hash);
      expect(redacted).toContain("[REDACTED_VERIFIER_HASH]");
    });

    it("prints a copyable invitation URL only on issue", () => {
      const token = "vbe_beta_test-invitation";
      const invite_url = `https://dash.vibeeasy.dev/signup?invite=${token}`;
      const view = {
        id: "test", status: "active" as const, email: null, has_token: true,
        claimed_by_user_id: null, expires_at: null, consumed_at: null,
        revoked_at: null, note: null, created_at: new Date(0).toISOString(),
        raw_token: token, invite_url,
      };
      expect(renderAdmissionPlain(view, "issue")).toContain(`Invite URL:  ${invite_url}`);
      expect(renderAdmissionPlain(view, "inspect")).not.toContain(token);
    });

    it("formatAdmissionView never exposes tokenHash", () => {
      const admission: BetaAdmission = {
        id: "0192458a-1234-7000-8000-000000000001",
        email: "user@example.com",
        tokenHash: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
        expiresAt: null,
        revokedAt: null,
        consumedAt: null,
        claimedByUserId: null,
        note: "Test invite",
        metadata: null,
        createdAt: new Date("2026-09-24T12:00:00Z"),
        updatedAt: new Date("2026-09-24T12:00:00Z"),
      };

      const view = formatAdmissionView(admission);
      expect((view as unknown as { tokenHash?: string }).tokenHash).toBeUndefined();
      expect(view.has_token).toBe(true);

      const plain = renderAdmissionPlain(view, "inspect");
      expect(plain).not.toContain("e3b0c44298fc");
      expect(plain).toContain("configured (hash hidden)");
    });
  });

  describe("Usage Errors and Exit Codes", () => {
    it("returns exit code 1 on missing command", async () => {
      let errOutput = "";
      const exitCode = await runCli([], {
        stderr: (msg) => {
          errOutput += msg;
        },
      });

      expect(exitCode).toBe(1);
      expect(errOutput).toContain("Missing command");
    });

    it("returns exit code 1 on missing inspect identifier", async () => {
      let errOutput = "";
      const exitCode = await runCli(["inspect", "--env", "development"], {
        stderr: (msg) => {
          errOutput += msg;
        },
      });

      expect(exitCode).toBe(1);
      expect(errOutput).toContain("Missing lookup identifier");
    });

    it("returns exit code 1 on missing revoke ID", async () => {
      let errOutput = "";
      const exitCode = await runCli(["revoke", "--env", "development"], {
        stderr: (msg) => {
          errOutput += msg;
        },
      });

      expect(exitCode).toBe(1);
      expect(errOutput).toContain("Missing admission ID to revoke");
    });

    it("returns exit code 1 on invalid --expires-at timestamp", async () => {
      let errOutput = "";
      const exitCode = await runCli([
        "issue",
        "--env",
        "development",
        "--email",
        "user@example.com",
        "--expires-at",
        "not-a-date",
      ], {
        stderr: (msg) => {
          errOutput += msg;
        },
      });

      expect(exitCode).toBe(1);
      expect(errOutput).toContain("Invalid --expires-at ISO timestamp");
    });

    it("returns exit code 0 and prints help with -h or --help", async () => {
      let output = "";
      const exitCode = await runCli(["--help"], {
        stdout: (msg) => {
          output += msg;
        },
      });

      expect(exitCode).toBe(0);
      expect(output).toContain("VibeEasy Closed-Beta Admission Maintainer CLI");
      expect(output).toContain("--confirm-production");
    });
  });
});

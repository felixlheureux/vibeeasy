import { getEnvironmentConfig } from "@vibeeasy/config";
import {
  type BetaAdmission,
  createBetaAdmission,
  createConnectedDatabase,
  type Database,
  type ConnectedDatabaseHandle,
  findActiveAdmissionByEmail,
  getBetaAdmission,
  revokeBetaAdmission,
  VibeEasyDbError,
} from "@vibeeasy/db";
import {
  formatAdmissionView,
  getHelpText,
  redactOutputString,
  renderAdmissionJson,
  renderAdmissionPlain,
} from "./render.js";
import type {
  AdmissionCliOptions,
  AdmissionCommand,
  RunCliOptions,
} from "./types.js";

/**
 * Parses duration strings like "30m", "1h", "24h", "7d", "30d".
 */
export function parseDuration(val: string): number {
  const match = val.trim().match(/^(\d+)([smhd])?$/i);
  const rawNum = match?.[1];
  if (!match || !rawNum) {
    throw new Error(
      `Invalid duration "${val}". Expected format like "24h", "7d", or "30d".`,
    );
  }
  const num = parseInt(rawNum, 10);
  const unit = (match[2] ?? "d").toLowerCase();
  let ms = num * 24 * 60 * 60 * 1000;
  if (unit === "s") ms = num * 1000;
  else if (unit === "m") ms = num * 60 * 1000;
  else if (unit === "h") ms = num * 60 * 60 * 1000;
  else if (unit === "d") ms = num * 24 * 60 * 60 * 1000;

  if (ms <= 0) {
    throw new Error(`Duration must be positive. Received "${val}".`);
  }
  return ms;
}

export function parseCliArgs(args: string[]): AdmissionCliOptions {
  const options: AdmissionCliOptions = {};
  const positional: string[] = [];

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (!arg) continue;

    if (arg === "-h" || arg === "--help") {
      options.help = true;
    } else if (arg === "--json") {
      options.json = true;
    } else if (arg === "--env" && i + 1 < args.length) {
      options.env = args[++i];
    } else if (arg === "--confirm-production") {
      options.confirmProduction = true;
    } else if (arg === "--email" && i + 1 < args.length) {
      options.email = args[++i];
    } else if (arg === "--token" && i + 1 < args.length) {
      options.token = args[++i];
    } else if (arg === "--generate-token") {
      options.generateToken = true;
    } else if (arg === "--note" && i + 1 < args.length) {
      options.note = args[++i];
    } else if (arg === "--expires-in" && i + 1 < args.length) {
      options.expiresIn = args[++i];
    } else if (arg === "--expires-at" && i + 1 < args.length) {
      options.expiresAt = args[++i];
    } else if (arg === "--force") {
      options.force = true;
    } else if (arg === "--id" && i + 1 < args.length) {
      options.id = args[++i];
    } else if (arg === "--user-id" && i + 1 < args.length) {
      options.userId = args[++i];
    } else if (!arg.startsWith("-")) {
      positional.push(arg);
    } else {
      throw new Error(`Unknown option: "${arg}". Use --help for usage.`);
    }
  }

  // Parse command from first positional if present
  if (positional.length > 0) {
    const first = positional[0]?.toLowerCase();
    if (["issue", "inspect", "revoke", "help"].includes(first ?? "")) {
      options.command = first as AdmissionCommand;
      positional.shift();
    }
  }

  // Remaining positional is treated as primary identifier
  if (positional.length > 0) {
    const idArg = positional[0] ?? "";
    if (options.command === "issue") {
      if (idArg.includes("@") && !options.email) {
        options.email = idArg;
      }
    } else if (options.command === "revoke") {
      if (!options.id) {
        options.id = idArg;
      }
    } else if (options.command === "inspect") {
      if (idArg.includes("@") && !options.email) {
        options.email = idArg;
      } else if (idArg.startsWith("vbe_beta_") && !options.token) {
        options.token = idArg;
      } else if (idArg.startsWith("user_") && !options.userId) {
        options.userId = idArg;
      } else if (!options.id) {
        options.id = idArg;
      }
    }
  }

  return options;
}

export async function runCli(
  args: string[],
  options?: RunCliOptions,
): Promise<number> {
  const stdout = options?.stdout ?? console.log;
  const stderr = options?.stderr ?? console.error;
  const processEnv = options?.env ?? process.env;

  let cliOpts: AdmissionCliOptions;
  try {
    cliOpts = parseCliArgs(args);
  } catch (err) {
    stderr(redactOutputString(`Usage error: ${(err as Error).message}`));
    return 1;
  }

  if (cliOpts.help || cliOpts.command === "help") {
    stdout(getHelpText());
    return 0;
  }

  if (!cliOpts.command) {
    stderr(
      redactOutputString(
        "Usage error: Missing command. Expected one of: issue, inspect, revoke, help. Run with --help for usage.",
      ),
    );
    return 1;
  }

  // Pre-validate command arguments before attempting connection or config resolution
  let expiresAt: Date | undefined;
  if (cliOpts.command === "issue") {
    if (cliOpts.expiresAt) {
      expiresAt = new Date(cliOpts.expiresAt);
      if (Number.isNaN(expiresAt.getTime())) {
        stderr(redactOutputString("Usage error: Invalid --expires-at ISO timestamp."));
        return 1;
      }
    } else if (cliOpts.expiresIn) {
      try {
        const ms = parseDuration(cliOpts.expiresIn);
        expiresAt = new Date(Date.now() + ms);
      } catch (err) {
        stderr(redactOutputString(`Usage error: ${(err as Error).message}`));
        return 1;
      }
    }

    if (cliOpts.token && cliOpts.token.trim().length < 32) {
      stderr(
        redactOutputString(
          "Usage error: Supplied admission token must have high entropy (minimum 32 characters).",
        ),
      );
      return 1;
    }
  } else if (cliOpts.command === "inspect") {
    const id = cliOpts.id?.trim() || undefined;
    const email = cliOpts.email?.trim() || undefined;
    const token = cliOpts.token?.trim() || undefined;
    const userId = cliOpts.userId?.trim() || undefined;

    if (!id && !email && !token && !userId) {
      stderr(
        redactOutputString(
          "Usage error: Missing lookup identifier. Specify an admission ID, email, token, or userId.",
        ),
      );
      return 1;
    }
  } else if (cliOpts.command === "revoke") {
    const id = cliOpts.id?.trim();
    if (!id) {
      stderr(redactOutputString("Usage error: Missing admission ID to revoke."));
      return 1;
    }
  }

  // Target environment is MANDATORY and EXPLICIT for all operations.
  // It is never defaulted, inferred from cwd, or inferred from ambient DATABASE_URL.
  if (!cliOpts.env || !cliOpts.env.trim()) {
    stderr(
      redactOutputString(
        "Usage error: Missing required --env option. Explicit target environment is required (local, development, test, production).",
      ),
    );
    return 2;
  }

  let envConfig: ReturnType<typeof getEnvironmentConfig>;
  try {
    envConfig = getEnvironmentConfig(cliOpts.env);
  } catch (err) {
    stderr(redactOutputString(`Configuration error: ${(err as Error).message}`));
    return 2;
  }

  // Production mutation safety gate
  const isMutatingCommand =
    cliOpts.command === "issue" || cliOpts.command === "revoke";
  if (
    envConfig.environment === "production" &&
    isMutatingCommand &&
    !cliOpts.confirmProduction
  ) {
    stderr(
      redactOutputString(
        "Safety error: Mutating production requires explicit --confirm-production flag.",
      ),
    );
    return 2;
  }

  // Database client resolution
  let db: Database;
  let dbHandle: ConnectedDatabaseHandle | undefined;

  if (options?.db) {
    db = options.db;
  } else {
    const rawUrl =
      envConfig.environment === "test"
        ? (processEnv.VIBEEASY_CLOUD_TEST_DATABASE_URL || processEnv.DATABASE_URL)
        : processEnv.DATABASE_URL;

    if (!rawUrl || !rawUrl.trim()) {
      stderr(
        redactOutputString(
          `Configuration error: DATABASE_URL is not set for environment "${envConfig.environment}". Set DATABASE_URL or run within Doppler.`,
        ),
      );
      return 2;
    }

    try {
      dbHandle = await createConnectedDatabase(rawUrl.trim());
      db = dbHandle.db;
    } catch (err) {
      stderr(
        redactOutputString(
          `Configuration error: Failed to initialize database connection: ${(err as Error).message}`,
        ),
      );
      return 2;
    }
  }

  try {
    switch (cliOpts.command) {
      case "issue": {
        const email = cliOpts.email?.trim() || undefined;

        // Idempotency / active admission check for email
        if (email && !cliOpts.force) {
          const active = await findActiveAdmissionByEmail(db, email);
          if (active) {
            if (active.consumedAt !== null) {
              const msg = `User "${email}" is already admitted (claimed by user "${active.claimedByUserId ?? "unknown"}"). Use --force to issue an additional admission.`;
              if (cliOpts.json) {
                stdout(
                  renderAdmissionJson({
                    error: "admission.already_admitted",
                    message: msg,
                    admission: formatAdmissionView(active),
                  }),
                );
              } else {
                stderr(redactOutputString(`Domain error: ${msg}`));
              }
              return 3;
            }

            const msg = `An active admission already exists for "${email}" (ID: ${active.id}). Use inspect to view it or --force to create a new one.`;
            if (cliOpts.json) {
              stdout(
                renderAdmissionJson({
                  error: "admission.already_active",
                  message: msg,
                  admission: formatAdmissionView(active),
                }),
              );
            } else {
              stderr(redactOutputString(`Domain error: ${msg}`));
            }
            return 3;
          }
        }

        const created = await createBetaAdmission(db, {
          email,
          token: cliOpts.token,
          generateToken: cliOpts.generateToken,
          note: cliOpts.note,
          expiresAt,
        });

        const view = formatAdmissionView(created.admission, {
          rawToken: created.rawToken,
        });

        if (created.rawToken && cliOpts.env === "development") {
          const inviteUrl = new URL("/signup", getEnvironmentConfig("development").dashboardUrl);
          inviteUrl.searchParams.set("invite", created.rawToken);
          view.invite_url = inviteUrl.href;
        }

        if (cliOpts.json) {
          stdout(renderAdmissionJson(view));
        } else {
          stdout(renderAdmissionPlain(view, "issue"));
        }
        return 0;
      }

      case "inspect": {
        const id = cliOpts.id?.trim() || undefined;
        const email = cliOpts.email?.trim() || undefined;
        const token = cliOpts.token?.trim() || undefined;
        const userId = cliOpts.userId?.trim() || undefined;

        if (!id && !email && !token && !userId) {
          stderr(
            "Usage error: Missing lookup identifier. Specify an admission ID, email, token, or userId.",
          );
          return 1;
        }

        const admission = await getBetaAdmission(db, {
          id,
          email,
          token,
          userId,
        });

        if (!admission) {
          const identifier = id ?? email ?? (token ? "[REDACTED_TOKEN]" : userId);
          const msg = `Admission not found for identifier: ${identifier}`;
          if (cliOpts.json) {
            stdout(
              renderAdmissionJson({
                error: "admission.not_found",
                message: msg,
              }),
            );
          } else {
            stderr(redactOutputString(`Domain error: ${msg}`));
          }
          return 3;
        }

        const view = formatAdmissionView(admission);
        if (cliOpts.json) {
          stdout(renderAdmissionJson(view));
        } else {
          stdout(renderAdmissionPlain(view, "inspect"));
        }
        return 0;
      }

      case "revoke": {
        const id = cliOpts.id?.trim();
        if (!id) {
          stderr("Usage error: Missing admission ID to revoke.");
          return 1;
        }

        const existing = await getBetaAdmission(db, { id });
        if (!existing) {
          const msg = `Admission not found: ${id}`;
          if (cliOpts.json) {
            stdout(
              renderAdmissionJson({
                error: "admission.not_found",
                message: msg,
              }),
            );
          } else {
            stderr(redactOutputString(`Domain error: ${msg}`));
          }
          return 3;
        }

        // Idempotent revoke: if already revoked, return convergent success
        if (existing.revokedAt !== null) {
          const view = formatAdmissionView(existing, { alreadyRevoked: true });
          if (cliOpts.json) {
            stdout(renderAdmissionJson(view));
          } else {
            stdout(renderAdmissionPlain(view, "revoke"));
          }
          return 0;
        }

        const revoked = await revokeBetaAdmission(db, id);
        const view = formatAdmissionView(revoked);
        if (cliOpts.json) {
          stdout(renderAdmissionJson(view));
        } else {
          stdout(renderAdmissionPlain(view, "revoke"));
        }
        return 0;
      }
    }
  } catch (err) {
    if (err instanceof VibeEasyDbError) {
      if (cliOpts.json) {
        stdout(
          renderAdmissionJson({
            error: err.code,
            message: err.message,
          }),
        );
      } else {
        stderr(redactOutputString(`Domain error: ${err.message || err.code}`));
      }
      return 3;
    }

    const safeMessage = redactOutputString((err as Error).message);
    if (cliOpts.json) {
      stdout(
        renderAdmissionJson({
          error: "internal.unexpected",
          message: safeMessage,
        }),
      );
    } else {
      stderr(`Internal error: ${safeMessage}`);
    }
    return 4;
  } finally {
    if (dbHandle) {
      try {
        await dbHandle.close();
      } catch (error) {
        stderr(redactOutputString(`Database cleanup error: ${error instanceof Error ? error.message : "unknown"}`));
      }
    }
  }
}

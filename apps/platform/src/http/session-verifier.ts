import { ControlPanelAccountSchema } from "@vibeeasy/contracts";
import type { Env } from "../env.js";
import { enrichError, VibeEasyError } from "../errors.js";
import type { Principal } from "../principal.js";

export type SessionVerification =
  | { kind: "authenticated"; principal: Principal }
  | { kind: "anonymous" };

export interface SessionVerifier {
  verify(request: Request): Promise<SessionVerification>;
}

// Internal decoder ceiling for the trusted Auth session response, not a public quota.
const MAX_SESSION_RESPONSE_BYTES = 16_384;

async function sessionBody(response: Response): Promise<unknown> {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("missing_session_body");
  const parts: Uint8Array[] = [];
  let size = 0;
  let failure: unknown;
  let failed = false;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_SESSION_RESPONSE_BYTES)
        throw new Error("session_response_too_large");
      parts.push(value);
    }
  } catch (cause) {
    failed = true;
    failure = enrichError(cause, { phase: "auth.session_read" });
  }
  try {
    await reader.cancel();
  } catch (cause) {
    if (!failed || cause !== failure) {
      const cleanup = enrichError(cause, { phase: "auth.session_cleanup" });
      failure = failed
        ? new AggregateError(
            [failure, cleanup],
            "Auth session read and cleanup failed",
            { cause: failure },
          )
        : cleanup;
      failed = true;
    }
  } finally {
    reader.releaseLock();
  }
  if (failed) throw failure;
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.byteLength;
  }
  const decoded = new TextDecoder("utf-8", {
    fatal: true,
    ignoreBOM: false,
  }).decode(bytes);
  try {
    return JSON.parse(decoded);
  } catch (cause) {
    if (!(cause instanceof SyntaxError)) throw cause;
    const safe = new SyntaxError("Auth session response is invalid JSON");
    safe.stack =
      "SyntaxError: Auth session response is invalid JSON\n" +
      (cause.stack ?? "")
        .split("\n")
        .filter((line) => /^\s+at /.test(line))
        .join("\n");
    throw safe;
  }
}

type AuthFetcher = { fetch(request: Request): Promise<Response> };

export class BetterAuthSessionVerifier implements SessionVerifier {
  constructor(
    private readonly authBaseUrl: string,
    private readonly authFetcher?: AuthFetcher,
  ) {}

  async verify(request: Request): Promise<SessionVerification> {
    const data = await this.readSession(request);
    return typeof data?.user?.id === "string" && data.user.id.length > 0
      ? { kind: "authenticated", principal: { userId: data.user.id } }
      : { kind: "anonymous" };
  }

  async readAccount(request: Request) {
    const data = await this.readSession(request);
    if (typeof data?.user?.id !== "string" || !data.user.id.length)
      throw new VibeEasyError("auth.required");
    const account = ControlPanelAccountSchema.safeParse({
      email: data.user.email,
    });
    if (!account.success)
      throw new VibeEasyError("auth.unavailable", {
        cause: new Error("invalid_session_account"),
      });
    return account.data;
  }

  private async readSession(
    request: Request,
  ): Promise<{ user?: { id?: unknown; email?: unknown } } | null> {
    const cookie = request.headers.get("cookie");
    const authorization = request.headers.get("authorization");
    if (!cookie && !authorization) return null;

    const headers = new Headers();
    if (cookie) headers.set("cookie", cookie);
    if (authorization) headers.set("authorization", authorization);
    const sessionRequest = new Request(
      new URL("/api/auth/get-session", this.authBaseUrl),
      { headers },
    );

    let response: Response;
    try {
      response = this.authFetcher
        ? await this.authFetcher.fetch(sessionRequest)
        : await fetch(sessionRequest);
    } catch (error) {
      throw new VibeEasyError("auth.unavailable", {
        cause: error,
        diagnostic: {
          provider: "better_auth",
          provider_operation: "session.get_session",
          phase: "auth_verification",
        },
      });
    }

    if (response.status === 401 || response.status === 403) {
      await response.body?.cancel();
      return null;
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new VibeEasyError("auth.unavailable", {
        cause: new Error("session_verification_failed"),
        diagnostic: {
          provider: "better_auth",
          provider_operation: "session.get_session",
          phase: "auth_verification",
        },
      });
    }

    let data: { user?: { id?: unknown; email?: unknown } } | null;
    try {
      data = (await sessionBody(response)) as {
        user?: { id?: unknown; email?: unknown };
      } | null;
    } catch (cause) {
      throw new VibeEasyError("auth.unavailable", {
        cause,
        diagnostic: {
          provider: "better_auth",
          provider_operation: "session.get_session",
          phase: "auth.session_decode",
        },
      });
    }
    return data;
  }
}

export function createSessionVerifier(env: Env) {
  return new BetterAuthSessionVerifier(
    env.BETTER_AUTH_URL ?? "http://localhost:8788",
    env.AUTH,
  );
}

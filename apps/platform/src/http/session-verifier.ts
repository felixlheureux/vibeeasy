import type { Env } from "../env.js";
import { VibeEasyError } from "../errors.js";
import type { Principal } from "../principal.js";

export type SessionVerification =
  | { kind: "authenticated"; principal: Principal }
  | { kind: "anonymous" };

export interface SessionVerifier {
  verify(request: Request): Promise<SessionVerification>;
}

type AuthFetcher = { fetch(request: Request): Promise<Response> };

export class BetterAuthSessionVerifier implements SessionVerifier {
  constructor(
    private readonly authBaseUrl: string,
    private readonly authFetcher?: AuthFetcher,
  ) {}

  async verify(request: Request): Promise<SessionVerification> {
    const cookie = request.headers.get("cookie");
    const authorization = request.headers.get("authorization");
    if (!cookie && !authorization) return { kind: "anonymous" };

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
      return { kind: "anonymous" };
    }
    if (!response.ok) {
      throw new VibeEasyError("auth.unavailable", {
        cause: new Error("session_verification_failed"),
        diagnostic: {
          provider: "better_auth",
          provider_operation: "session.get_session",
          phase: "auth_verification",
        },
      });
    }

    let data: { user?: { id?: unknown } } | null;
    try {
      data = (await response.json()) as { user?: { id?: unknown } } | null;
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
    return typeof data?.user?.id === "string" && data.user.id.length > 0
      ? { kind: "authenticated", principal: { userId: data.user.id } }
      : { kind: "anonymous" };
  }
}

export function createSessionVerifier(env: Env): SessionVerifier {
  return new BetterAuthSessionVerifier(
    env.BETTER_AUTH_URL ?? "http://localhost:8788",
    env.AUTH,
  );
}

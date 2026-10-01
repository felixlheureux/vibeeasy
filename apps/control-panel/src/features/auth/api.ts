import { ControlPanelIdentitySchema } from "@vibeeasy/contracts";
import { ApiFailure, getJson, HttpFailure } from "@/lib/api/client";

export class SessionRequired extends Error {}

export async function readIdentity(signal?: AbortSignal) {
  try {
    const identity = await getJson(
      "/api/identity",
      ControlPanelIdentitySchema,
      signal,
    );
    if (!identity.authenticated) throw new SessionRequired();
    return identity;
  } catch (error) {
    if (
      (error instanceof HttpFailure && error.status === 401) ||
      (error instanceof ApiFailure && error.problem.code === "auth.required")
    )
      throw new SessionRequired();
    throw error;
  }
}

import { ControlPanelIdentitySchema } from "@vibeeasy/contracts";
import { getJson, HttpFailure } from "@/lib/api/client";

export class SessionRequired extends Error {}

export async function readIdentity(signal?: AbortSignal): Promise<boolean> {
  try {
    const identity = await getJson(
      "/api/identity",
      ControlPanelIdentitySchema,
      signal,
    );
    if (!identity.authenticated) throw new SessionRequired();
    return true;
  } catch (error) {
    if (error instanceof HttpFailure && error.status === 401)
      throw new SessionRequired();
    throw error;
  }
}
